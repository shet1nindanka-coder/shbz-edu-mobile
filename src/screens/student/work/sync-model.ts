// Pure rules of the student's homework and «Занятие» screens added at the 21.12.2026 sync (93-sync-student
// §2.4, §2.5, §2.9; 94 R8) and in the evening of 23.12.2026 (97-sync-student-shell §2.4, §2.5). No React Native import:
// unit-tested (tests/student-work-sync.test.ts).
import { hasErrorCode, isApiError } from '@/api/errors';
import type { ActiveLessonDto, GetLessonResponse, HomeworkNumberMark, HomeworkSummaryDto, LessonItemDto, ScheduleLessonDto, StoredFileRef, StudentHomeworkNumberDto } from '@/api/types';
import { homeworkLabel, homeworkLabelWithTopics } from '@/domain/auto-title';
import { formatInZone } from '@/domain/dates';
import { homeworkDaysLeft, type HomeworkDaysLeft } from '@/domain/homework-deadline';
import { groupNumbersByTopic } from '@/domain/homework-topics';
import { keepTogether } from '@/domain/keep-together';
import { lessonClosesAt } from '@/domain/lesson-status';
import { formatLessonWhen, type NearDayTexts } from '@/domain/lesson-when';
import { dayOffset } from '@/domain/schedule-view';
import { STRIP_HOLDS_ALL } from '@/domain/number-focus';
import { capitalized } from '@/domain/text';
import { DEVICE_ZONE, type DisplayZone } from '@/domain/time-zone';
import { whiteboardPhase } from '@/domain/whiteboard';
import { format, plural, type Locale } from '@/lib/i18n';

import { joinFacts, topicsBeyondTitle, waitingRequests } from '../study/schedule-model';

type HomeworkNaming = Parameters<typeof homeworkLabelWithTopics>[0];

/**
 * The header of one homework: «ДЗ 2 · Логарифмы, Дроби» alone — its row in the list has the same words — and, under a name of the
 * teacher's own, the topics it does not say.
 */
export function homeworkTitles(assignment: HomeworkNaming, texts: { homeworkN: string; homeworkNTopic: string }): { title: string; subtitle?: string } {
  if (assignment.title?.trim()) return { title: homeworkLabel(assignment, texts), subtitle: assignment.topicTitle.trim() || undefined };
  return { title: homeworkLabelWithTopics(assignment, texts) };
}

/** How often the «Доска» button is re-evaluated while the tab is in front (94 R8). */
export const BOARD_BUTTON_TICK_MS = 30_000;

/**
 * Days left of a homework (`homeworkDaysLeft`): null when there is no deadline, it is done or overdue. An
 * `urgent` one (≤ 1 day) draws its caption in the status yellow (94 R25).
 */
export function homeworkUrgency(
  deadlineAt: string | null,
  completed: boolean,
  nowMs: number,
  zone: DisplayZone = DEVICE_ZONE,
): HomeworkDaysLeft | null {
  if (!deadlineAt) return null;
  const deadline = new Date(deadlineAt);
  if (Number.isNaN(deadline.getTime())) return null;
  return homeworkDaysLeft(deadline, new Date(nowMs), zone, completed);
}

/** «срок сегодня» / «осталось 3 дня» (`dict.student.daysLeft`): kept for the row's screen-reader label. */
export function daysLeftText(daysLeft: HomeworkDaysLeft, copy: { today: string; forms: readonly string[] }, locale: Locale): string {
  return daysLeft.days <= 0 ? copy.today : plural(locale, daysLeft.days, copy.forms);
}

/** The tone of a homework's deadline caption: red when overdue, yellow when urgent, else muted. */
export function deadlineTone(attention: boolean, daysLeft: HomeworkDaysLeft | null): 'attention' | 'warning' | 'muted' {
  if (attention) return 'attention';
  return daysLeft?.urgent ? 'warning' : 'muted';
}

/**
 * A number with the mark its homework SHOWS (`shownMarks`). What a raw number of the server has is `HomeworkNumberMark`: `markedBefore` keeps the two apart, so
 * a raw one does not pass where a shown one is asked for.
 */
export type ShownMark<T extends HomeworkNumberMark = HomeworkNumberMark> = Omit<T, 'markedBefore'> & { markedBefore?: undefined };

/**
 * [MOBILE] 102 · 2.9: «не решено» that is older than the homework is not shown in it — one given today began with half a red bar for what was written in
 * autumn. Number by number, until somebody has judged it since (`markedBefore`, the server knows); green and yellow are counted, and «1/3» must stay true.
 * For the eye alone — the bar, the tiles, the number that opens, the card, the words about the marks, «перерешать» of the row. The records of checks,
 * «Проверит учитель» and the verdicts go on with the raw marks: they compare them with what the phone had seen.
 *
 * `foundWrong` — the numbers a check of this very homework has found wrong, as the phone remembers (`foundWrong`): their red is of it, whatever the server
 * says. «Неверно» over an old red changes no mark, and a server that goes by the day of the mark alone would leave a grey tile under «Перерешать: 211».
 */
export function shownMarks<T extends HomeworkNumberMark & { homeworkNumberId: string }>(numbers: readonly T[], foundWrong: ReadonlySet<string>): ShownMark<T>[] {
  return numbers.map((number) => ({ ...number, status: number.markedBefore && !foundWrong.has(number.homeworkNumberId) ? null : number.status, markedBefore: undefined }));
}

export type HomeworkHint = 'overdue' | 'oldMarks' | 'oldMarksSent' | 'status';

/**
 * What stands under the numbers (93-sync-student §2.5 items 2, 4): that an overdue one can still be handed in, while it is not done; what the marks
 * are not of (`marksOrigin`); else how marks are set. One line, but in an overdue one with old marks: red with nothing handed in, it was explained by
 * nothing (Кирилл and his father, round 7). Of the marks there are two short sentences, whoever checks (round 10; there were five, up to three lines under a
 * fresh homework): «Отметки — с прошлых работ», and with photos on the page «Отметки прежние» — a teacher may have marked by those. Seen with the hints off
 * too, as on the site (owner 09.12.2026).
 *
 * `explains` — [MOBILE] 102 · 9.12: «Отметки ставит автопроверка…» is for one who has never handed in anything (`useFirstHandIn`), while something of this
 * homework is still his to hand in, and an AI will look at it. He has seen it once his first check has run, and the line does not come back. Without the AI
 * the card under it says who checks.
 */
export function homeworkHints(overdueOpen: boolean, marks: MarksOrigin, explains = false): readonly HomeworkHint[] {
  const late: readonly HomeworkHint[] = overdueOpen ? ['overdue'] : [];
  if (marks !== null) return [...late, marks === 'old' ? 'oldMarks' : 'oldMarksSent'];
  return overdueOpen || !explains ? late : ['status'];
}

/**
 * The fact under the bar, one at a time: under «Сдано, ждёт проверки» a photo lies on the phone that is not handed in, and that is his next step;
 * the teacher has changed the homework since the last hand-in — the bell brought the
 * student here for that, and its row goes out as he comes; every number was solved before anything was handed in, so there is
 * nothing to do; what was sent waits for the teacher, which the headline says (`homeworkWait`), and of a large homework how much has no mark yet; a part of
 * it is with him, «1 фото у учителя» (`isPartWithTeacher`, 102 · 9.13), and the headline goes on counting what is left; some of what is left waits for him; some of the numbers are counted with mistakes. `changedAt` — `useHomeworkChange(…).at`, null after a day.
 */
export function homeworkFact(state: {
  /** The teacher has the homework, and one more photo is not with him yet: «не все фото сданы», as in the list. */
  unsentMore?: boolean;
  changedAt: string | null;
  handedInAt: string | null;
  completed: boolean;
  /** Nothing has been handed in: the marks are of other work. */
  untouched: boolean;
  /** Photos wait on the page, and a button to hand them in stands under them: «сдавать ничего не нужно» would argue with it. */
  attached: number;
  /** «Сдано, ждёт проверки» of the whole homework (100 §3.2): the headline says it. */
  waits?: boolean;
  /** A sheet of a large homework is with the teacher, and the rest is still to be handed in. */
  part?: boolean;
  /** Of the numbers that are left (`leftToTeacher`): «Осталось 2 из 3» does not say that one of the two is not his. */
  withTeacher: number;
  mistakes: number;
}): 'unsentMore' | 'changed' | 'solvedBefore' | 'waits' | 'part' | 'withTeacher' | 'withMistakes' | null {
  if (state.unsentMore) return 'unsentMore';
  if (state.changedAt !== null && (state.handedInAt === null || Date.parse(state.changedAt) > Date.parse(state.handedInAt))) return 'changed';
  if (state.completed && state.untouched && state.attached === 0) return 'solvedBefore';
  if (state.waits) return 'waits';
  if (state.part) return 'part';
  if (state.withTeacher > 0) return 'withTeacher';
  return state.mistakes > 0 ? 'withMistakes' : null;
}

/** The later of two moments; null — there is neither. */
export function laterOf(a: string | null | undefined, b: string | null | undefined): string | null {
  if (!a || !b) return a || b || null;
  return Date.parse(b) > Date.parse(a) ? b : a;
}

/** Whose the marks of a homework are, when they are not of what lies there: `old` — of earlier work; `unsent` — not of the photos on the page. */
export type MarksOrigin = 'old' | 'unsent' | null;

/**
 * The marks were there before the homework: a mark belongs to the number, so a homework nothing has been handed in for yet may
 * open red, or even done — and says why. With photos that were never checked they are not about those photos, and that is
 * all the app knows: a teacher may have marked by them. `photosReviewed` — he has, with all of them before him.
 *
 * `unjudged` — the page has photos nobody has answered yet, attached, on the phone, on their way or being checked: then the marks are of before, whatever
 * was checked earlier. «Отметки — с прошлых работ» had turned into «Отметки ставит автопроверка» the moment he pressed «Сдать», over the same red tiles.
 *
 * Asked of the marks that are SHOWN (`shownMarks`): an old red is not any more, and a line about it would explain what is not there (102 R5).
 */
export function marksOrigin(homework: Untouched & { photosReviewed?: boolean; numbers: readonly ShownMark[] }, unjudged = false): MarksOrigin {
  if (homework.numbers.every((number) => number.status === null)) return null;
  if (unjudged) return 'unsent';
  if (homework.latestCheckStatus !== null || homework.photosReviewed) return null;
  return isUntouched(homework) ? 'old' : 'unsent';
}

type Untouched = Pick<HomeworkSummaryDto, 'latestCheckStatus' | 'photosCount'>;

/**
 * No check, and no photo either: the teacher sees one that is only attached — the check is switched off, or it was never sent — and may have
 * marked by it, and his «не решено» is no mark of earlier work. One rule for the page of the homework and the page of a number.
 */
export function isUntouched(homework: Untouched): boolean {
  return homework.latestCheckStatus === null && homework.photosCount === 0;
}

/**
 * «добавлены № 308, 310; убран № 211» of a line that wraps: «убран № 211» goes down in one piece, and the parts are told apart by
 * a semicolon — the dot of the bell hung at the end of the line.
 */
export function heldChanges(changes: string): string {
  return changes.replace(/[ \u00a0]· /g, '; ').replace(/ (?=(?:№|Nos?\.) \d)/g, '\u00a0').replace(/(№|Nos?\.) (?=\d)/g, '$1\u00a0');
}

/**
 * The number a homework opens at first: the one whose question has not reached the teacher — waiting for the connection, or refused —,
 * of two the newer. After a restart the page opened at the first unsolved one, and nothing said where the question was (Полина).
 */
export function newestDraftId(numberIds: readonly string[], draftOf: (numberId: string) => { updatedAt: number } | null): string | null {
  let newest: { id: string; at: number } | null = null;
  for (const id of numberIds) {
    const at = draftOf(id)?.updatedAt;
    if (at !== undefined && (newest === null || at > newest.at)) newest = { id, at };
  }
  return newest?.id ?? null;
}

/**
 * Whether «засчитано с ошибками: 2» is said under the bar: only of numbers the eye does not see. With all of them in the row, or in the
 * grid of a tablet, the yellow tiles say it right under it, and say which.
 */
export function mistakesOutOfSight(total: number, grid: boolean): boolean {
  return !grid && total > STRIP_HOLDS_ALL;
}

type TopicNumber = Pick<StudentHomeworkNumberDto, 'homeworkNumberId' | 'topicId' | 'topicTitle' | 'topicTheoryFile'>;

/** The numbers in the site's topic order (`groupNumbersByTopic`): the main topic first, then by appearance. */
export function numbersByTopic<T extends Pick<StudentHomeworkNumberDto, 'topicId' | 'topicTitle'>>(mainTopicId: string | null, numbers: readonly T[]): T[] {
  return groupNumbersByTopic(mainTopicId, numbers).flatMap((group) => group.numbers);
}

/** How many topics the homework's numbers belong to: from two on, the selected card names its topic. */
export function topicCount(numbers: readonly Pick<StudentHomeworkNumberDto, 'topicId'>[]): number {
  return new Set(numbers.map((number) => number.topicId)).size;
}

export type TheoryTopic = { topicId: string; topicTitle: string; file: StoredFileRef };

/**
 * Topics of the homework that have a theory file, main first, in the order of `assignmentTopics` (93-sync-student §2.5 item 3): the
 * «Теория» button is there when there is one, and what it opens says `theoryOfNumber`.
 */
export function theoryTopics(mainTopicId: string | null, numbers: readonly TopicNumber[]): TheoryTopic[] {
  return groupNumbersByTopic(mainTopicId, numbers).flatMap(({ topicId, topicTitle, numbers: ofTopic }) => {
    const file = ofTopic.find((number) => number.topicTheoryFile !== null)?.topicTheoryFile;
    return file ? [{ topicId, topicTitle, file }] : [];
  });
}

/**
 * What the book opens: the theory of the topic of the number on the card. With one file in a homework of two topics it opened that one
 * over a number of the other (Саша). `absent` — his topic has no file: its name, for the title over the rows of the others.
 */
export function theoryOfNumber(
  topics: readonly TheoryTopic[],
  number: Pick<StudentHomeworkNumberDto, 'topicId' | 'topicTitle'> | undefined,
): { opens: TheoryTopic | null; absent: string | null } {
  if (!number) return { opens: topics.length === 1 ? topics[0] : null, absent: null };
  const opens = topics.find((topic) => topic.topicId === number.topicId) ?? null;
  return { opens, absent: opens ? null : number.topicTitle };
}

/**
 * [MOBILE] Where the pupil reads the statement of a number (102 · 1.7): in its text, in the tasks PDF of its topic — the card offers «Условие — в PDF
 * заданий темы» —, or nowhere yet: then one line stands in its very place, «Условия пока нет, спроси учителя» (`m.common.math.noStatementStudent`), or
 * «Условия пока нет» of a number that is counted or that nobody has set. It said nothing, and he looked for the statement further down. One rule for the
 * card in a homework, the page of a number and the card of a lesson; a text of blanks is none. Ask only when it is known whether the topic has the file.
 */
export function statementPlace({ conditionLatex, topicTasksFile }: { conditionLatex: string | null; topicTasksFile: object | null }): 'text' | 'pdf' | 'none' {
  if ((conditionLatex ?? '').trim() !== '') return 'text';
  return topicTasksFile ? 'pdf' : 'none';
}

/**
 * The lesson whose whiteboard the «Доска» button opens (94 R8): next to an active lesson, that lesson while
 * its board is open; otherwise the server's `openBoardLessonId`. `nowMs` is the server-corrected now.
 */
export function boardLessonId(data: Pick<GetLessonResponse, 'active' | 'openBoardLessonId'>, nowMs: number): string | null {
  const active: ActiveLessonDto | null = data.active;
  if (active) return whiteboardPhase(active, nowMs) === 'open' ? active.lessonId : null;
  return data.openBoardLessonId;
}

type LessonTexts = {
  nextLesson: string;
  nextLessonToday: string;
  nextLessonTomorrow: string;
  leadOne: string;
  leadMany: string;
  liveUntil: string;
  timeRange: string;
};

/**
 * «Следующее занятие — сегодня, 17:00» / «— завтра, 17:00» / «— сб, 12 декабря, 11:00» (site `nextLessonLine`):
 * today and tomorrow are the reader's calendar days.
 */
export function nextLessonLine(startsAt: string, nowMs: number, locale: Locale, zone: DisplayZone, t: LessonTexts): string {
  const time = formatInZone(startsAt, 'time', locale, zone) ?? '';
  const days = dayOffset(new Date(startsAt), new Date(nowMs), zone);
  if (days <= 0) return format(t.nextLessonToday, { time });
  if (days === 1) return format(t.nextLessonTomorrow, { time });
  const date = formatInZone(startsAt, 'weekdayDayMonth', locale, zone) ?? '';
  return format(t.nextLesson, { date: `${date}, ${time}` });
}

/**
 * «Следующее занятие» / «Сегодня, 16:40»: in two lines everywhere on a phone — «завтра, 16:00» fitted beside it and «сегодня, 16:40»
 * did not, and the dash hung at the end of the line. `wide` — there is room for one line, as the site has it.
 */
export function heldLessonLine(line: string, wide = false): string {
  const [name, ...date] = line.split(' — ');
  if (date.length === 0) return line;
  const held = keepTogether(date.join(' — '));
  return wide ? `${name}\u00a0— ${held}` : `${name}\n${capitalized(held)}`;
}

export type RequestRow = {
  lessonId: string;
  name: string;
  /** «Сегодня, 15:50–17:20» */
  when: string;
  /** Who is to answer. Of a lesson the schedule does not know yet — nobody. */
  teacherNames: readonly string[];
  /** The lesson has ended and nobody has answered: for twenty minutes more the teacher may still let him in. */
  over: boolean;
};

type RequestedLesson = Pick<ScheduleLessonDto, 'id' | 'startsAt' | 'durationMinutes' | 'signup' | 'status' | 'enrolled' | 'nameNearTime' | 'teacherNames'>;

/** What the schedule says of a lesson whose request has been taken back or answered. */
const ANSWERED: ReadonlySet<ScheduleLessonDto['signup']> = new Set<ScheduleLessonDto['signup']>(['request', 'declined']);

const endOf = (lesson: Pick<ScheduleLessonDto, 'startsAt' | 'durationMinutes'>): number => Date.parse(lesson.startsAt) + lesson.durationMinutes * 60_000;

/**
 * The requests to join other lessons that stand over his own one: of lessons that are still on. One that has ended unanswered is told of
 * where he waits for it alone (`requestRows`).
 */
export function requestsBeside<T extends Pick<ScheduleLessonDto, 'id' | 'enrolled' | 'signup' | 'status' | 'startsAt' | 'durationMinutes'>>(lessons: readonly T[], currentId: string, nowMs: number): T[] {
  return openRequests(lessons, nowMs).filter((lesson) => lesson.id !== currentId && endOf(lesson) > nowMs);
}

/**
 * The requests that can still be answered (`waitingRequests`): a schedule read some time ago does not know that a lesson has closed
 * since.
 */
export function openRequests<T extends Pick<ScheduleLessonDto, 'enrolled' | 'signup' | 'status' | 'startsAt' | 'durationMinutes'>>(lessons: readonly T[], nowMs: number): T[] {
  return waitingRequests(lessons).filter((lesson) => (lessonClosesAt(lesson)?.getTime() ?? 0) > nowMs);
}

/**
 * The rows of «Ждём ответа учителя»: the requests of the schedule (`openRequests`), the earliest first. `newest` — the one request
 * the lesson tab is told of. It is shown until the schedule says it was taken back or answered: before that has been read, and in the
 * twenty minutes after the end, when the schedule has the lesson as over but the teacher may still let the student in. That it is `over`
 * the row says: «Обзор» and «Расписание» said «прошло», and the tab went on spinning (Мария, round 8). While another one is still waited
 * for, those that are over are left out.
 */
export function requestRows(
  lessons: readonly RequestedLesson[] | undefined,
  newest: GetLessonResponse['pendingJoinRequest'],
  nowMs: number,
  { locale, zone, days }: { locale: Locale; zone: DisplayZone; days: NearDayTexts },
): RequestRow[] {
  const when = (startsAt: string, end: number | null) =>
    keepTogether(capitalized(`${formatLessonWhen(startsAt, nowMs, locale, days, zone)}${end ? `–${formatInZone(new Date(end), 'time', locale, zone) ?? ''}` : ''}`));
  const known = newest && lessons?.find((lesson) => lesson.id === newest.lessonId);
  const waits = known ? !known.enrolled && !ANSWERED.has(known.signup) : newest !== null;
  const rows = openRequests(lessons ?? [], nowMs);
  if (known && waits && !rows.includes(known)) rows.push(known);
  const shown = rows.map((lesson) => ({ lessonId: lesson.id, name: lesson.nameNearTime, startsAt: lesson.startsAt, end: endOf(lesson) as number | null, teacherNames: lesson.teacherNames }));
  if (newest && !known) shown.push({ lessonId: newest.lessonId, name: newest.title, startsAt: newest.startsAt, end: null, teacherNames: [] });
  const all = shown
    .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt))
    .map(({ lessonId, name, startsAt, end, teacherNames }) => ({ lessonId, name, when: when(startsAt, end), teacherNames, over: end !== null && end <= nowMs }));
  const waited = all.filter((row) => !row.over);
  return waited.length > 0 ? waited : all;
}

/** At most so many topics of the next lesson are rows with their theory. */
const THEORY_ROWS = 4;

/** The topics of a lesson that have a theory file, in the lesson's order. */
export function theoryOfLesson<T extends { title: string }>(titles: readonly string[], library: readonly T[]): T[] {
  return [...new Set(titles)].flatMap((title) => library.find((topic) => topic.title === title) ?? []).slice(0, THEORY_ROWS);
}

/**
 * The topics the line of the next lesson names: all of them, or none — when each has its row with the theory under it, or the name says them. Of two topics
 * the one without a row stood there alone, and «Обзор» named both (Полина, round 10).
 */
export function topicsToName(name: string, titles: readonly string[], theory: readonly { title: string }[]): readonly string[] {
  const beyond = topicsBeyondTitle(name, titles);
  return beyond.every((title) => theory.some((topic) => topic.title === title)) ? [] : beyond;
}

/** «ведёт Анна Петрова» / «ведут Анна Петрова, Олег Смирнов»; null without leaders (site `leadersLabel`). */
export function leadersLabel(names: readonly string[], t: Pick<LessonTexts, 'leadOne' | 'leadMany'>): string | null {
  if (names.length === 0) return null;
  return names.length > 1 ? format(t.leadMany, { names: names.join(', ') }) : format(t.leadOne, { name: names[0] });
}

/** The distinct topics of some numbers of a lesson, in their order. */
export function lessonTopics(items: readonly Pick<LessonItemDto, 'topicTitle'>[]): string[] {
  return [...new Set(items.map((item) => item.topicTitle).filter(Boolean))];
}

/**
 * The line under «Занятие» while a lesson is on: «Математика · Логарифмы» — which lesson it is, without the day and the time (the
 * line above the numbers says «Идёт до 11:18»). The topic stands here when all the main numbers are of one and the name does not
 * say it; several are named at their numbers. The extra part does not count: the student does not see it yet.
 */
export function lessonHeaderLine(lesson: { nameNearTime: string; items: readonly Pick<LessonItemDto, 'topicTitle' | 'isExtra'>[] }): string {
  const topics = lessonTopics(lesson.items.filter((item) => !item.isExtra));
  return joinFacts([lesson.nameNearTime, topics.length === 1 ? (topicsBeyondTitle(lesson.nameNearTime, topics)[0] ?? null) : null]);
}

/**
 * The time fact of an active lesson (site `activeLessonMeta` without the leaders): «Идёт до 11:18» while it
 * runs by the schedule, else «10:30–11:18» (before the start and during the late hand-in).
 */
export function lessonTimeFact(
  lesson: Pick<ActiveLessonDto, 'startsAt' | 'endsAt'>,
  nowMs: number,
  locale: Locale,
  zone: DisplayZone,
  t: Pick<LessonTexts, 'liveUntil' | 'timeRange'>,
): string {
  const start = Date.parse(lesson.startsAt);
  const end = Date.parse(lesson.endsAt);
  const endText = formatInZone(lesson.endsAt, 'time', locale, zone) ?? '';
  if (nowMs >= start && nowMs < end) return format(t.liveUntil, { time: endText });
  return format(t.timeRange, { start: formatInZone(lesson.startsAt, 'time', locale, zone) ?? '', end: endText });
}

/**
 * What a refused «я в классе» means for `retryUntilDone` (95-sync-student §2.5 item 2): no answer, `429` and `5xx` —
 * again, not sooner than the server asked for; any other refusal is final, and repeating it would change nothing.
 */
export function joinAnswer(failure: unknown): boolean | { waitMs: number } {
  if (!isApiError(failure)) return false;
  const passing = failure.status === 0 || failure.status === 429 || failure.status >= 500;
  if (!passing) return true;
  return failure.retryAfterSeconds ? { waitMs: failure.retryAfterSeconds * 1000 } : false;
}

/**
 * Whether the same shots may be sent once more after a failed hand-in (95-sync-student §2.2 item 6): not when the lesson
 * or the number is closed for them, the AI is not allowed (nothing has failed then, 100 R11), or the files themselves were refused.
 */
export function canSendAgain(failure: unknown): boolean {
  return !hasErrorCode(
    failure,
    'lessonNotActive',
    'lessonNotFound',
    'alreadyAccepted',
    'itemNotFound',
    'extraPartLocked',
    'noConsent',
    'uploadUnsupportedType',
    'uploadRejected',
    'uploadBadName',
    'uploadTooLarge',
  );
}

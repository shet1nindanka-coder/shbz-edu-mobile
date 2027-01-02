// Pure rules of the student «Обзор» (site `app/(dashboard)/student/page.tsx`, 93-sync-student S1). No React.
import type { ActiveLessonDto, GetHomeworksResponse, StudentProgressCountsDto, StudentProgressTopicDto } from "@/api/types";
import { progressBarShares } from "@/domain/student-progress";

import { lessonParts, overdueHomeworks, splitHomeworks, visibleLessonItems } from "../work/logic";

/** The site's `UpcomingDeadlinesCard limit={4}`. */
const UPCOMING_LIMIT = 4;
/** … of them overdue, while something else of his fills the rest. */
const LATE_LIMIT = 2;
/** … and at most so many after them that have a photo nobody has handed in. */
const UNSENT_LIMIT = 2;

/**
 * The homework rows of the overview: four of «Активные» (`splitHomeworks`), the overdue ones first — [MOBILE] 102 · 1.8 —, but at most two of them
 * while something of his is ahead: four old overdue ones used to push tomorrow's off the home screen, and with two the nearest deadline is always here.
 * Then what is ahead, what has no deadline, and last those that are with the teacher. After the four come those further down with a photo that was
 * taken and not handed in (`unsent` — `HomeworkRowWords.unsent`): in the fifth homework it was forgotten without a word (Артём, round 10). `more` — the
 * row «Все ДЗ» under a list that does not hold every unfinished one; null when every one fits. Its `overdue` — how many of them ALL are overdue, while
 * one of those is not among the rows: «Просрочено: 3» leads to them. One that is wholly with the
 * teacher (`useWaitingHomeworks`) is not counted: he has nothing to do in it. `asks` — something is left to hand in at all: «Сдай ДЗ на
 * проверку» under the week is said while there is.
 */
export function upcomingHomeworks<T extends Parameters<typeof splitHomeworks>[0][number]>(
  assignments: readonly T[],
  now: number,
  waiting: ReadonlySet<string>,
  unsent: ReadonlySet<string> = new Set(),
  limit: number = UPCOMING_LIMIT,
): { upcoming: T[]; more: { overdue: number } | null; asks: boolean } {
  const { active } = splitHomeworks(assignments, now, waiting);
  const overdue = overdueHomeworks(active, now, waiting);
  const others = active.filter((homework) => !overdue.includes(homework));
  const ahead = others.filter((homework) => !waiting.has(homework.id)).length;
  const first = [...overdue.slice(0, Math.max(LATE_LIMIT, limit - ahead)), ...others].slice(0, limit);
  const forgotten = active.filter((homework) => unsent.has(homework.id) && !first.includes(homework));
  const upcoming = [...first, ...forgotten.slice(0, UNSENT_LIMIT)];
  return {
    upcoming,
    more: active.length > upcoming.length ? { overdue: overdue.every((homework) => upcoming.includes(homework)) ? 0 : overdue.length } : null,
    asks: active.some((homework) => !waiting.has(homework.id)),
  };
}

/** The four parts of a thin status bar, as `StatusBar` takes them (flex weights that sum to 100). */
export type ProgressBarParts = { green: number; yellow: number; red: number; none: number };

/**
 * The bar of one «Мой прогресс» topic: the site's shares (`progressBarShares` — a non-empty status is at least
 * 2 % wide, so one marked number of fifty is still seen), and the unmarked rest as the empty track.
 */
export function progressBarParts(counts: StudentProgressCountsDto): ProgressBarParts {
  const shares = progressBarShares(counts);
  const none = Math.max(0, 100 - shares.green - shares.yellow - shares.red);
  return { ...shares, none };
}

/**
 * «засчитано 10» over the column of «Мой прогресс» (102 · 7.16): green and yellow of ALL the topics, as each row counts them — also of those that
 * are behind «Показать ещё». The teacher reads the same ten as «решено 6, с ошибками 4».
 */
export function countedTotal(topics: readonly Pick<StudentProgressTopicDto, "counts">[]): number {
  return topics.reduce((total, { counts }) => total + counts.green + counts.yellow, 0);
}

/** «Мой прогресс» of a phone: more topics than this are not shown at once … */
const TOPICS_WHOLE = 8;
/** … but so many of them. */
const TOPICS_SHOWN = 6;

/**
 * The topics «Мой прогресс» shows on a phone: after a year there are twenty, three screens of them, and the two or three with red were lost
 * (Артём, round 9). Chosen first — the topics with a red number, then those of homeworks that are not done, then by the book; drawn they always
 * stand in the order of the book, as they come. `hidden` — how many are behind «Показать ещё {n}».
 */
export function shownTopics<T extends Pick<StudentProgressTopicDto, "counts" | "numbers">>(
  topics: readonly T[],
  homeworks: GetHomeworksResponse["assignments"],
  now: number,
): { shown: readonly T[]; hidden: number } {
  if (topics.length <= TOPICS_WHOLE) return { shown: topics, hidden: 0 };
  const set = new Set(splitHomeworks(homeworks, now).active.flatMap(({ numbers }) => numbers.map((number) => number.homeworkNumberId)));
  const rank = (topic: T) => (topic.counts.red > 0 ? 0 : topic.numbers.some(({ id }) => set.has(id)) ? 1 : 2);
  // A stable sort keeps the book within each of the three.
  const chosen = new Set([...topics].sort((left, right) => rank(left) - rank(right)).slice(0, TOPICS_SHOWN));
  return { shown: topics.filter((topic) => chosen.has(topic)), hidden: topics.length - TOPICS_SHOWN };
}

/**
 * The unmarked numbers of a topic that nothing asks for now: no unfinished homework has them, and the lesson that is on has not set them.
 * In one group with the rest «Не отмечено · 6» looked like a debt of numbers nobody had given (Илья, Тимур, round 7). Null — the
 * homeworks or the lesson are not read, and nothing is guessed. `lesson` — null when none is on.
 */
export function unsetNumberIds(
  topic: Pick<StudentProgressTopicDto, "numbers">,
  homeworks: Pick<GetHomeworksResponse, "available" | "assignments"> | undefined,
  lesson: Pick<ActiveLessonDto, "items" | "closesAt"> | null | undefined,
  now: number,
): ReadonlySet<string> | null {
  if (!homeworks?.available || lesson === undefined) return null;
  const isOn = lesson !== null && Date.parse(lesson.closesAt) > now;
  const set = new Set([
    ...splitHomeworks(homeworks.assignments, now).active.flatMap(({ numbers }) => numbers.map((number) => number.homeworkNumberId)),
    // The numbers of the extra part are not named before it opens: here neither (`numberPlace`).
    ...(isOn ? visibleLessonItems(lessonParts(lesson.items)).map((item) => item.homeworkNumberId) : []),
  ]);
  return new Set(topic.numbers.filter(({ id, status }) => status === null && !set.has(id)).map(({ id }) => id));
}

/** Route name of the tab «обзор» (`useCurrentTab`). */
export const HOME_TAB = "(home)";

/** A number was opened from the sheet of a topic: `leaving` — its page is on the way, `over` — it lies over the overview. */
export type ProgressReturn = "leaving" | "over";

/**
 * Where a student who opened a number from «Мой прогресс» is now (`tab` — null while something lies over the tabs). `back` — the
 * overview is in front again: the sheet of the topic opens once more. Another tab in front — he has gone elsewhere, and it is
 * forgotten; so it is when he asks for the overview itself, «обзор» in the dock, over the page of the number (`useSectionOpened`).
 */
export function progressReturn(state: ProgressReturn | null, tab: string | null): ProgressReturn | "back" | null {
  if (state === null) return null;
  if (tab === null) return "over";
  if (tab !== HOME_TAB) return null;
  return state === "over" ? "back" : "leaving";
}

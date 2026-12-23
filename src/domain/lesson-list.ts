// Ported 1:1 from the site (lib/lesson-list.ts). Re-port instead of hand-editing; anything the app changes on purpose
// is marked [MOBILE]: the query is built by hand, as everywhere in the domain (the URLSearchParams of React Native is
// not a full one), and `nextLessonShow` is the same rule for a screen that keeps the portions in its state instead of
// the address.

type RawParams = Record<string, string | string[] | undefined>;

export const LESSON_LIST_STEP = 30;
/** Дальше листать историю незачем: занятие ученика ищут на его странице, во вкладке «Занятия». */
export const LESSON_LIST_MAX = 300;

/** past: 0 — прошедшие свёрнуты. */
export type LessonListShow = { upcoming: number; past: number };

function parseShow(value: string | string[] | undefined) {
  const parsed = Number(Array.isArray(value) ? value[0] : value);

  return Number.isFinite(parsed) ? Math.min(LESSON_LIST_MAX, Math.max(LESSON_LIST_STEP, Math.floor(parsed))) : LESSON_LIST_STEP;
}

export function parseLessonListShow(params: RawParams): LessonListShow {
  return { upcoming: parseShow(params.upcoming), past: params.past === undefined ? 0 : parseShow(params.past) };
}

function lessonListHref(basePath: string, show: LessonListShow) {
  // [MOBILE] built by hand; both values are plain numbers.
  const search: string[] = [];

  if (show.upcoming > LESSON_LIST_STEP) {
    search.push(`upcoming=${show.upcoming}`);
  }

  if (show.past > 0) {
    search.push(`past=${show.past}`);
  }

  return search.length > 0 ? `${basePath}?${search.join("&")}` : basePath;
}

/** Адрес кнопки «Прошедшие занятия»: раскрывает первую порцию или сворачивает раздел. */
export function togglePastLessonsHref(basePath: string, show: LessonListShow): string {
  return lessonListHref(basePath, { ...show, past: show.past > 0 ? 0 : LESSON_LIST_STEP });
}

/** Адрес следующей порции раздела; null — показывать больше нечего. */
export function nextLessonListHref(
  basePath: string,
  show: LessonListShow,
  section: keyof LessonListShow,
  total: number
): string | null {
  const next = nextLessonShow(show[section], total); // [MOBILE] the condition itself is `nextLessonShow`

  return next === null ? null : lessonListHref(basePath, { ...show, [section]: next });
}

/**
 * [MOBILE] How many rows the next press of «Показать ещё» shows in a section that shows `show` of `total`; null — nothing
 * more to show. The rule of `nextLessonListHref` for screens that keep the portions in state.
 */
export function nextLessonShow(show: number, total: number): number | null {
  return show >= total || show >= LESSON_LIST_MAX ? null : Math.min(LESSON_LIST_MAX, show + LESSON_LIST_STEP);
}

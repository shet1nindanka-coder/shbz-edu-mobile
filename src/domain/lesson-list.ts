// Ported 1:1 from the site (lib/lesson-list.ts) — only the imports differ. Re-port instead of hand-editing; anything the
// app changes on purpose is marked [MOBILE].
import { FOLDED_LIST_MAX, FOLDED_LIST_STEP, foldedListRules, nextFoldedShow } from "./folded-list";

// Порции в списке занятий: «Ближайшие» и раскрытые «Прошедшие» (адрес ?upcoming=60&past=90). Прошедшие спрятаны
// под кнопкой, пока в адресе нет past (решение владельца 23.12.2026). Тесты — tests/lesson-list.test.ts.

export const LESSON_LIST_STEP = FOLDED_LIST_STEP;
/** Дальше листать историю незачем: занятие ученика ищут на его странице, во вкладке «Занятия». */
export const LESSON_LIST_MAX = FOLDED_LIST_MAX;

const rules = foldedListRules("upcoming", "past");

export const parseLessonListShow = rules.parse;
export const togglePastLessonsHref = rules.toggleHref;
export const nextLessonListHref = rules.nextHref;

/** [MOBILE] The next portion of a section for a screen that keeps the portions in its state. */
export const nextLessonShow = nextFoldedShow;

/**
 * [MOBILE] What a lesson is called and what it is about, for the student: the same words in the schedule, on «Обзор», in the window of
 * the lesson and in the bell. No React; unit-tested in tests/student-schedule-model.test.ts.
 */
import { factsOf } from "@/domain/keep-together";
import { format } from "@/lib/i18n";

/** As much of a `ScheduleLessonDto` as its name needs (this layer imports nothing of the API). */
type NamedLesson = { isOpen: boolean; enrolled: boolean; nameNearTime: string; topicTitles: readonly string[] };

/** «Индивидуальное» of a lesson set up for the student alone, unless its name says so. */
export function oneToOne(lesson: Pick<NamedLesson, "isOpen" | "enrolled" | "nameNearTime">, word: string): string | null {
  return lesson.enrolled && !lesson.isOpen && !/индивидуальн|one-to-one|individual/i.test(lesson.nameNearTime) ? word : null;
}

/**
 * THE name of a lesson for the student: «Индивидуальное · Математика», else as it is called. Beside «Индивидуальное · Квадратные
 * функции» of a teacher a bare «Математика» was taken for a lesson of another kind (Софья, Даша).
 */
export function studentLessonName(lesson: Pick<NamedLesson, "isOpen" | "enrolled" | "nameNearTime">, word: string): string {
  const kind = oneToOne(lesson, word);
  return kind === null ? lesson.nameNearTime : `${kind}\u00a0· ${lesson.nameNearTime}`;
}

/**
 * `topicMore` — «{topic} и ещё {n}», `dict.planner.lessonBoard`; `topicAlso`, `topicsAlso` — «Ещё тема: {topics}», `m.shell.notifications`.
 */
export type TopicFactTexts = { topicMore: string; topicAlso: string; topicsAlso: string };

/** The topics the name of a lesson does not say, if only by the first word («Индивидуальное · Производная» of «Производная и исследование функций»). */
function unsaidTopics(lesson: Pick<NamedLesson, "nameNearTime" | "topicTitles">): string[] {
  const named = lesson.nameNearTime.toLocaleLowerCase();
  const parts = factsOf(named);
  const said = (title: string) => named.includes(title) || parts.some((part) => title.startsWith(part));
  return lesson.topicTitles.filter((title) => !said(title.toLocaleLowerCase()));
}

/**
 * What an own lesson is about, in its row: «Квадратные функции», «Квадратные функции и ещё 1»; null — its name says it, or it has no
 * topics. Six rows of nine read «Математика», and every window had to be opened to tell them apart (Софья). A name that says one of
 * several tells the row apart by itself: the others are in the window.
 */
export function rowTopicFact(lesson: Pick<NamedLesson, "nameNearTime" | "topicTitles">, texts: Pick<TopicFactTexts, "topicMore">): string | null {
  const [topic, ...rest] = unsaidTopics(lesson);
  if (topic === undefined || rest.length + 1 < lesson.topicTitles.length) return null;
  return rest.length > 0 ? format(texts.topicMore, { topic, n: rest.length }) : topic;
}

/**
 * The same in the bell, whose row is the whole news: when the name says one of several — «Ещё тема: Линейные уравнения»: under
 * «Системы уравнений» the bare second topic argued with the first (Полина).
 */
export function topicFact(lesson: Pick<NamedLesson, "nameNearTime" | "topicTitles">, texts: TopicFactTexts): string | null {
  const unsaid = unsaidTopics(lesson);
  if (unsaid.length === 0 || unsaid.length === lesson.topicTitles.length) return rowTopicFact(lesson, texts);
  return format(unsaid.length > 1 ? texts.topicsAlso : texts.topicAlso, { topics: unsaid.join(", ") });
}

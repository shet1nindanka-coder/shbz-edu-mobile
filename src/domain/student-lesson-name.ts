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
 * `topicMore` — «{topic} и ещё {n}», `dict.planner.lessonBoard`; `topicAlso`, `topicsAlso` — «Ещё тема: {topics}», `m.student.schedule`.
 */
export type TopicFactTexts = { topicMore: string; topicAlso: string; topicsAlso: string };

/**
 * What an own lesson is about in one fact: «Квадратные функции», «Квадратные функции и ещё 1»; null — its name says it, if only by the
 * first word («Индивидуальное · Производная» of «Производная и исследование функций»), or it has no topics. Six rows of nine read
 * «Математика», and every window had to be opened to tell them apart (Софья). The name says one of several — «Ещё тема: Линейные
 * уравнения»: under «Системы уравнений» the bare second topic argued with the first (Полина).
 */
export function topicFact(lesson: Pick<NamedLesson, "nameNearTime" | "topicTitles">, texts: TopicFactTexts): string | null {
  const named = lesson.nameNearTime.toLocaleLowerCase();
  const parts = factsOf(named);
  const said = (title: string) => named.includes(title) || parts.some((part) => title.startsWith(part));
  const unsaid = lesson.topicTitles.filter((title) => !said(title.toLocaleLowerCase()));
  const [topic, ...rest] = unsaid;
  if (topic === undefined) return null;
  if (unsaid.length < lesson.topicTitles.length) return format(rest.length > 0 ? texts.topicsAlso : texts.topicAlso, { topics: unsaid.join(", ") });
  return rest.length > 0 ? format(texts.topicMore, { topic, n: rest.length }) : topic;
}

// Pure rules of «Теория» (round 9 of the test people): the lesson a topic is marked with, and whether the list leaves out a topic of his own.
// No React — tests/student-theory-model.test.ts.
import type { ScheduleLessonDto } from "@/api/types";

/**
 * The nearest own lesson that has a topic with theory. `lessons` — as the clock has them (`asOfNow`). Two open lessons without topics that
 * Вера had signed up for stood before the one the theory was for, and took «к занятию: чт, 31 декабря» away from it.
 */
export function theoryLesson<T extends Pick<ScheduleLessonDto, "enrolled" | "status" | "startsAt" | "topicTitles">>(lessons: readonly T[], library: readonly { title: string }[]): T | null {
  const titles = new Set(library.map((topic) => topic.title));
  const own = lessons.filter((lesson) => lesson.enrolled && lesson.status !== "FINISHED" && lesson.topicTitles.some((title) => titles.has(title)));
  return own.reduce<T | null>((nearest, lesson) => (nearest === null || Date.parse(lesson.startsAt) < Date.parse(nearest.startsAt) ? lesson : nearest), null);
}

/**
 * A topic he has met — in his progress, or as the main one of a homework — is not in the library: only topics with a file are. `topicIds` — what
 * is read of them; not read — nothing is said.
 */
export function missesOwnTopic(topicIds: readonly string[], library: readonly { id: string }[]): boolean {
  const known = new Set(library.map((topic) => topic.id));
  return topicIds.some((id) => !known.has(id));
}

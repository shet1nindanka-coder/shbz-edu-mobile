/**
 * Deleting a student with the whole history — the mock port of the site's `lib/student-delete.ts`
 * (95-sync-teacher-students §2.11, 96 R30). Only a DEVELOPER deletes; the caller has checked it.
 *
 * Two rules about lessons. Those that have started stay: the hours of a teacher are counted from the attendance marks
 * (he is paid for them), so the student's mark moves into the lesson itself (`Lesson.goneAttendance`). The upcoming
 * one-to-one lessons are deleted: without their only student they would just take up time in the schedule.
 *
 * With him go the drafts of his homework and what a teacher wrote about him in the lessons that stay (owner 26.12.2026, 100 O14): a lesson nobody
 * else takes part in loses its own title and the wish of its AI pick — both are often about him. An open lesson and one of several keep theirs.
 */
import type { Lesson, StudentDeletionFacts } from "@/api/types";

import { getDictionary } from "@/i18n/get-dictionary";

import type { MockStore } from "../store/store";

/** Started by the schedule, or finished without ever having had a time: the lesson counts as held. */
export function isHeldLesson(lesson: Pick<Lesson, "kind" | "startsAt" | "finishedAt">, now: number): boolean {
  if (lesson.kind !== "LESSON") return false;
  return lesson.startsAt !== null ? new Date(lesson.startsAt).getTime() <= now : lesson.finishedAt !== null;
}

/** An upcoming lesson of this student alone (not an open one, where a seat simply becomes free). */
export function isUpcomingOneToOne(store: MockStore, lesson: Lesson, studentId: string, now: number): boolean {
  return (
    lesson.kind === "LESSON" &&
    !lesson.isOpen &&
    lesson.finishedAt === null &&
    lesson.startsAt !== null &&
    new Date(lesson.startsAt).getTime() > now &&
    store.participants.by("lessonId", lesson.id).every((participant) => participant.studentId === studentId)
  );
}

function lessonsOf(store: MockStore, studentId: string): { lesson: Lesson; attendance: Lesson["goneAttendance"][number] }[] {
  return store.participants.by("studentId", studentId).flatMap((participant) => {
    const lesson = store.lessons.get(participant.lessonId);
    return lesson ? [{ lesson, attendance: participant.attendance }] : [];
  });
}

/** What a deletion erases and what it keeps — for the confirmation dialog. */
export function studentDeletionFacts(store: MockStore, studentId: string, now: number): StudentDeletionFacts {
  const lessons = lessonsOf(store, studentId);
  return {
    homeworks: store.homeworks.by("studentId", studentId).length,
    photos: store.files.by("uploadedById", studentId).length,
    upcomingLessons: lessons.filter(({ lesson }) => isUpcomingOneToOne(store, lesson, studentId, now)).length,
    heldLessons: lessons.filter(({ lesson }) => isHeldLesson(lesson, now)).length,
  };
}

/** A lesson that went with the student, and whose schedule has changed. */
export type DeletedLesson = { id: string; leaderIds: string[] };

/**
 * Deletes the account with everything that belongs to it; returns the lessons that went with it, so the caller can tell
 * their leaders. Call it inside `store.transaction(...)`. The cascade of a lesson also closes its whiteboard and its call.
 */
export function deleteStudentAccount(
  store: MockStore,
  deps: {
    /** Read before the delete: the co-leader rows go with the lesson. */
    leaderIds: (lesson: Lesson) => string[];
    deleteStudent: (studentId: string) => void;
    deleteLesson: (lessonId: string) => void;
    removeFileIfUnreferenced: (fileId: string) => void;
    /** His answers about the AI end today: the first step, they outlive him. */
    endConsent: (studentId: string) => void;
  },
  studentId: string,
  now: number,
): DeletedLesson[] {
  deps.endConsent(studentId);
  const lessons = lessonsOf(store, studentId);
  /** With this student alone. */
  const alone = lessons.filter(({ lesson }) => store.participants.by("lessonId", lesson.id).every((participant) => participant.studentId === studentId));
  const draftIds = alone.filter(({ lesson }) => lesson.kind === "HOMEWORK").map(({ lesson }) => lesson.id);
  const upcoming: DeletedLesson[] = lessons
    .filter(({ lesson }) => isUpcomingOneToOne(store, lesson, studentId, now))
    .map(({ lesson }) => ({ id: lesson.id, leaderIds: deps.leaderIds(lesson) }));
  const fileIds = store.files.by("uploadedById", studentId).map((file) => file.id);

  for (const { lesson, attendance } of lessons) {
    if (!isHeldLesson(lesson, now)) continue;
    store.lessons.update(lesson.id, { goneAttendance: [...lesson.goneAttendance, attendance] });
  }
  // Homeworks (numbers, photos, checks), lesson participations (items, submissions), statuses, history, notifications,
  // profile, parent calls and sessions go with the account.
  deps.deleteStudent(studentId);
  for (const lesson of upcoming) deps.deleteLesson(lesson.id);
  for (const draftId of draftIds) deps.deleteLesson(draftId);
  for (const { lesson } of alone) {
    if (lesson.kind !== "LESSON" || lesson.isOpen || !store.lessons.has(lesson.id)) continue;
    // «Математика» with `autoTitle`: what is shown is made anew from the subject and the start (`lessonDisplayTitle`).
    const title = lesson.autoTitle ? {} : { title: getDictionary("ru").lessonTitle.subjects[lesson.subject], autoTitle: true };
    store.lessons.update(lesson.id, { ...title, planParams: null });
  }
  // The files he uploaded that nothing references any more.
  for (const fileId of fileIds) deps.removeFileIfUnreferenced(fileId);
  return upcoming;
}

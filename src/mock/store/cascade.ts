/**
 * Delete rules of the database, imitated on the mock store (docs/spec/09-data-i18n-math.md §1.3).
 *
 * These functions only remove / detach rows — the "foreign key" level. Authorisation, validation, realtime
 * events, audit rows and deadline-mirror recomputation belong to the calling rule or member. Call them
 * inside `store.transaction(...)` when the operation has other steps.
 */
import { pickMainTopicId } from "@/domain/homework-topics";

import type { MockStore } from "./store";

/** Removes a file row when nothing references it any more (topic files, answer files, photos). Returns true when removed. */
export function deleteFileIfUnreferenced(store: MockStore, fileId: string | null | undefined): boolean {
  if (!fileId || !store.files.has(fileId)) return false;
  if (isFileReferenced(store, fileId)) return false;
  store.files.delete(fileId);
  return true;
}

/** True while a topic, a number, an attached photo, a check snapshot or a lesson submission points at the file. */
export function isFileReferenced(store: MockStore, fileId: string): boolean {
  return (
    store.topics.some((topic) => topic.theoryFileId === fileId || topic.homeworkFileId === fileId || topic.answersFileId === fileId) ||
    store.numbers.some((number) => number.answerFileId === fileId) ||
    store.homeworkPhotos.by("fileId", fileId).length > 0 ||
    store.homeworkCheckPhotos.by("fileId", fileId).length > 0 ||
    store.submissionPhotos.by("fileId", fileId).length > 0
  );
}

/** Deletes one check with its results and snapshot photos (and the photo files nothing else uses). */
export function deleteHomeworkCheck(store: MockStore, checkId: string): void {
  const photos = store.homeworkCheckPhotos.by("checkId", checkId);
  for (const photo of photos) store.homeworkCheckPhotos.delete(photo.id);
  for (const result of store.homeworkCheckResults.by("checkId", checkId)) store.homeworkCheckResults.delete(result.id);
  for (const job of store.jobs.by("refId", checkId)) store.jobs.delete(job.id);
  store.rowScripts.delete(checkId);
  store.homeworkChecks.delete(checkId);
  for (const photo of photos) deleteFileIfUnreferenced(store, photo.fileId);
}

/**
 * Deletes a homework assignment with its numbers, attached photos and checks.
 * The mirrored `StudentTopicNumberStatus.deadlineAt` is NOT touched here: the caller recomputes it
 * (`ctx.homework.recomputeDeadlines`) — rows with `statusChangedAt` must survive.
 *
 * The student's part of the draft it was issued from is a draft again: its stamp goes with the homework (98 R20). The site
 * clears it only when a teacher cancels and tells the other cases when it reads; here every way a homework disappears
 * (cancelled, its topic or student deleted) passes through this function, so a stamp never points at nothing.
 * `updatedAt` stays — it is the moment the set was asked of the AI, not of this change.
 */
export function deleteHomeworkAssignment(store: MockStore, assignmentId: string): void {
  for (const link of store.homeworkNumbers.by("assignmentId", assignmentId)) store.homeworkNumbers.delete(link.id);
  const photos = store.homeworkPhotos.by("assignmentId", assignmentId);
  for (const photo of photos) store.homeworkPhotos.delete(photo.id);
  for (const check of store.homeworkChecks.by("assignmentId", assignmentId)) deleteHomeworkCheck(store, check.id);
  for (const participant of store.participants.filter((row) => row.issuedAssignmentId === assignmentId)) {
    store.participants.update(participant.id, { issuedAssignmentId: null, issuedAt: null });
  }
  store.homeworks.delete(assignmentId);
  for (const photo of photos) deleteFileIfUnreferenced(store, photo.fileId);
}

/** Deletes one lesson submission with its photos. */
export function deleteLessonSubmission(store: MockStore, submissionId: string): void {
  const photos = store.submissionPhotos.by("submissionId", submissionId);
  for (const photo of photos) store.submissionPhotos.delete(photo.id);
  for (const job of store.jobs.by("refId", submissionId)) store.jobs.delete(job.id);
  store.rowScripts.delete(submissionId);
  store.submissions.delete(submissionId);
  for (const photo of photos) deleteFileIfUnreferenced(store, photo.fileId);
}

/** Deletes one item of a participant's set with its submissions. */
export function deleteLessonItem(store: MockStore, itemId: string): void {
  for (const submission of store.submissions.by("itemId", itemId)) deleteLessonSubmission(store, submission.id);
  store.lessonItems.delete(itemId);
}

/** Deletes one participant of a lesson / draft with the items, submissions and pending generation. */
export function deleteLessonParticipant(store: MockStore, participantId: string): void {
  for (const item of store.lessonItems.by("participantId", participantId)) deleteLessonItem(store, item.id);
  for (const job of store.jobs.by("refId", participantId)) store.jobs.delete(job.id);
  store.planScripts.delete(participantId);
  store.participants.delete(participantId);
}

/**
 * Deletes the whiteboard of a lesson: the board row and every item, soft-deleted ones included. Only the rows —
 * closing the board's streams is `ctx.board.forget` (which calls this). The saved PDF stays: it outlives the board.
 */
export function deleteBoard(store: MockStore, lessonId: string): void {
  for (const item of store.boardItems.by("lessonId", lessonId)) store.boardItems.delete(item.id);
  store.boards.delete(lessonId);
}

/**
 * Deletes a lesson or a homework draft with its participants, co-leaders, join requests, whiteboard rows and the
 * whiteboard's PDF. Issued homeworks of a draft stay.
 */
export function deleteLesson(store: MockStore, lessonId: string): void {
  for (const participant of store.participants.by("lessonId", lessonId)) deleteLessonParticipant(store, participant.id);
  for (const row of store.coTeachers.by("lessonId", lessonId)) store.coTeachers.delete(row.id);
  for (const row of store.joinRequests.by("lessonId", lessonId)) store.joinRequests.delete(row.id);
  deleteBoard(store, lessonId);
  store.boardPdfs.delete(lessonId);
  store.lessons.delete(lessonId);
}

/** The site's `onDelete: SetNull` of `LessonBoardItem.authorId`: the items of a deleted user stay on the boards. */
function detachBoardAuthor(store: MockStore, userId: string): void {
  for (const item of store.boardItems.by("authorId", userId)) store.boardItems.update(item.id, { authorId: null });
}

/** Deletes every session of a user (password reset by staff, account deletion). */
export function deleteUserSessions(store: MockStore, userId: string): number {
  const sessions = store.sessions.by("userId", userId);
  for (const session of sessions) store.sessions.delete(session.id);
  return sessions.length;
}

/**
 * Deletes a student with everything that belongs to them: statuses, progress events, notifications,
 * profile, homework assignments (numbers, photos, checks), lesson participations (items, submissions),
 * parent-call rows, favorite marks, join requests, sessions and limiter buckets keyed by the user. Their
 * whiteboard items stay, without an author.
 */
export function deleteStudent(store: MockStore, studentId: string): void {
  for (const row of store.favorites.by("studentId", studentId)) store.favorites.delete(row.id);
  for (const row of store.joinRequests.by("studentId", studentId)) store.joinRequests.delete(row.id);
  for (const row of store.statuses.by("studentId", studentId)) store.statuses.delete(row.id);
  for (const row of store.progressEvents.by("studentId", studentId)) store.progressEvents.delete(row.id);
  for (const row of store.notifications.by("userId", studentId)) store.notifications.delete(row.id);
  const profile = store.profiles.findUnique("userId", studentId);
  if (profile) store.profiles.delete(profile.id);
  for (const assignment of store.homeworks.by("studentId", studentId)) deleteHomeworkAssignment(store, assignment.id);
  for (const participant of store.participants.by("studentId", studentId)) deleteLessonParticipant(store, participant.id);
  for (const call of store.parentCalls.by("studentId", studentId)) store.parentCalls.delete(call.id);
  // The answers of a consent are its proof: they outlive him, without the account (100 §4.3); the parent's link goes.
  for (const answer of store.consentAnswers.by("studentId", studentId)) store.consentAnswers.update(answer.id, { studentId: null });
  store.consentLinks.delete(studentId);
  detachBoardAuthor(store, studentId);
  deleteUserSessions(store, studentId);
  store.limiterBuckets.deleteWhere((bucket) => bucket.identifier === studentId);
  store.users.delete(studentId);
}

/**
 * Deletes a teacher (91-sync-developer C2): (1) every lesson where they are the primary leader and that has other
 * co-leaders passes to the earliest co-leader (`createdAt` asc, then `teacherId` asc), whose co-teacher row is
 * removed; (2) their remaining lessons / drafts keep living with `teacherId = null`; (3) files they uploaded pass to
 * `heirId` (the acting developer); (4) sessions, favorites and co-teacher rows go, `ParentCallLog.teacherId` and
 * `HomeworkAssignment.issuedById` → null, whiteboard items lose their author. Nobody inherits students (students
 * are shared). Returns the number of lessons left without a leader (`releasedLessons`).
 */
export function deleteTeacher(store: MockStore, teacherId: string, heirId: string, now: string): number {
  let releasedLessons = 0;
  for (const lesson of store.lessons.by("teacherId", teacherId)) {
    const heir = store.coTeachers
      .by("lessonId", lesson.id)
      .filter((row) => row.teacherId !== teacherId)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.teacherId.localeCompare(b.teacherId))[0];
    if (heir) {
      store.coTeachers.delete(heir.id);
      store.lessons.update(lesson.id, { teacherId: heir.teacherId, updatedAt: now });
    } else {
      store.lessons.update(lesson.id, { teacherId: null, updatedAt: now });
      releasedLessons += 1;
    }
  }
  for (const row of store.coTeachers.by("teacherId", teacherId)) store.coTeachers.delete(row.id);
  for (const row of store.favorites.by("teacherId", teacherId)) store.favorites.delete(row.id);
  for (const file of store.files.by("uploadedById", teacherId)) store.files.update(file.id, { uploadedById: heirId });
  for (const call of store.parentCalls.by("teacherId", teacherId)) store.parentCalls.update(call.id, { teacherId: null });
  for (const row of store.homeworks.by("issuedById", teacherId)) store.homeworks.update(row.id, { issuedById: null, updatedAt: now });
  for (const row of store.notifications.by("userId", teacherId)) store.notifications.delete(row.id);
  // What he had accepted is a proof, too: it outlives the account.
  for (const row of store.legalAcceptances.by("userId", teacherId)) store.legalAcceptances.update(row.id, { userId: null, userGoneAt: now });
  detachBoardAuthor(store, teacherId);
  deleteUserSessions(store, teacherId);
  store.limiterBuckets.deleteWhere((bucket) => bucket.identifier === teacherId);
  store.users.delete(teacherId);
  return releasedLessons;
}

/**
 * Deletes one number of a topic: statuses, progress events, homework-assignment links, lesson items (with
 * submissions) and check results that point at it. Assignments left without numbers are NOT removed here.
 */
export function deleteNumber(store: MockStore, numberId: string): void {
  for (const row of store.statuses.by("homeworkNumberId", numberId)) store.statuses.delete(row.id);
  for (const row of store.progressEvents.by("homeworkNumberId", numberId)) store.progressEvents.delete(row.id);
  for (const row of store.homeworkNumbers.by("homeworkNumberId", numberId)) store.homeworkNumbers.delete(row.id);
  for (const item of store.lessonItems.by("homeworkNumberId", numberId)) deleteLessonItem(store, item.id);
  for (const row of store.homeworkCheckResults.by("homeworkNumberId", numberId)) store.homeworkCheckResults.delete(row.id);
  const number = store.numbers.get(numberId);
  store.numbers.delete(numberId);
  if (number) deleteFileIfUnreferenced(store, number.answerFileId);
}

/**
 * Deletes a topic: its numbers (see `deleteNumber`), the homework assignments that hold only this topic's numbers
 * (an assignment with numbers of other topics survives and gets a new main topic — 91-sync-developer C12), and
 * `Lesson.topicId` → null. Returns the number of topic files that were removed because nothing else
 * references them.
 */
export function deleteTopic(store: MockStore, topicId: string, now: string): number {
  const topic = store.topics.get(topicId);
  if (!topic) return 0;
  for (const assignment of store.homeworks.by("topicId", topicId)) {
    const otherTopicIds = store.homeworkNumbers
      .by("assignmentId", assignment.id)
      .map((link) => store.numbers.get(link.homeworkNumberId)?.topicId)
      .filter((id): id is string => Boolean(id) && id !== topicId);
    const mainTopicId = otherTopicIds.length > 0 ? pickMainTopicId(otherTopicIds) : null;
    if (mainTopicId) store.homeworks.update(assignment.id, { topicId: mainTopicId, updatedAt: now });
    else deleteHomeworkAssignment(store, assignment.id);
  }
  for (const number of store.numbers.by("topicId", topicId)) deleteNumber(store, number.id);
  for (const lesson of store.lessons.by("topicId", topicId)) store.lessons.update(lesson.id, { topicId: null, updatedAt: now });
  store.topics.delete(topicId);
  let removedFiles = 0;
  for (const fileId of [topic.theoryFileId, topic.homeworkFileId, topic.answersFileId]) {
    if (deleteFileIfUnreferenced(store, fileId)) removedFiles += 1;
  }
  return removedFiles;
}

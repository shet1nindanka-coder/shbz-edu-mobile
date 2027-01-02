/**
 * `StudentStudyApi` on the mock store — deadlines, theory library, number detail, personal note
 * (docs/spec/02-student-study.md §2 – §4, §6 as corrected by 90-addendum-1 A.6; 00 §1.4.2, §2.5).
 *
 * The three reads are the site's server-component readers (`getStudentHomeworkDeadlines`,
 * `getStudentTheoryLibrary`, `findTopicIdByNumber` + `getStudentNumberDetail`); the write is
 * `POST /api/student/topic-status` without the redundant `topicId`. A student never changes a colour here:
 * the only column this member writes is `StudentTopicNumberStatus.note`.
 */
import type { StudentStudyApi } from "@/api/client";
import type { HomeworkDeadlineSummary, Lesson, LessonParticipant, ScheduleLessonDto, TheoryLibraryResponse } from "@/api/types";
import { LIMITS } from "@/api/types";
import type { AuditTextKey } from "@/domain/audit-text";
import { seatsExceedCall } from "@/domain/lesson-call";
import { deriveLessonStatus, deriveScheduledLessonStatus } from "@/domain/lesson-status";
import { DAY_MS, mskToday } from "@/domain/moscow-time";
import { resolveSignupState } from "@/domain/open-lesson";
import { lessonTopicTitles } from "@/domain/schedule-view";
import { clippedText } from "@/domain/storable";
import { buildStudentProgressTopics } from "@/domain/student-progress";

import type { MockContext } from "../context";
import type { MockUser } from "../store/schema";

/** `findScheduleRows` (lib/open-lessons-data.ts): how far back the schedule reaches and how many rows each half keeps. */
const SCHEDULE_PAST_WINDOW_MS = 45 * DAY_MS;
const SCHEDULE_MAX_PAST_LESSONS = 150;
const SCHEDULE_MAX_UPCOMING_LESSONS = 300;

/** The request body of the note endpoint as the server sees it: the note, or "the `note` key is absent". */
type NoteBody = { provided: true; note: string } | { provided: false };

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

/**
 * What the server would read from `{ note: <argument> }`. The typed method always passes a string; a mock,
 * like a server, does not trust that: `undefined` is a body without the `note` key, `null` clears, any other
 * value is stringified (the site's `String(body.note ?? "")`).
 */
function readNoteBody(value: unknown): NoteBody {
  if (value === undefined) return { provided: false };
  return { provided: true, note: value === null ? "" : String(value) };
}

export function createStudentStudy(ctx: MockContext): StudentStudyApi {
  const { store, errors, auth, q, limits } = ctx;

  const lessonNotFound = () => errors.notFound("lessonNotFound", (dict) => dict.apiCommon.lessonNotFound);

  /** The site reads `lessonId` from the body: an empty one is `400 invalidData`, before the lesson is looked up. */
  const requireLessonId = (lessonId: unknown): string => {
    const id = typeof lessonId === "string" ? lessonId.trim() : "";
    if (!id) throw errors.invalidData((dict) => dict.apiCommon.invalidData);
    return id;
  };

  /**
   * The site's `announceScheduleChange({ lessonId, teacherId, studentIds: [student] })`: `schedule-changed` to every
   * role, and a `lesson-activity` that reaches the primary leader's board and the student's «Урок» tab.
   */
  const announce = (lesson: Lesson, studentId: string): void => {
    ctx.announceScheduleChange(lesson.id);
    ctx.emit({ kind: "lesson-activity", lessonId: lesson.id, teacherId: lesson.teacherId, studentId });
  };

  /**
   * The site's `auditLessonEvent` for the four sign-up endpoints (93-sync-student §2.14): category DATA, the lesson
   * as the target (its stored title snapshot, as the site reads `lesson.title`), the text params `{ title, startsAt,
   * name }` and `meta { lessonId, studentId }` for the journal's search by person. Written after the store change.
   */
  const auditSignup = (lesson: Lesson, student: MockUser, action: string, key: AuditTextKey): void => {
    ctx.audit.write({
      category: "DATA",
      action,
      actor: student,
      targetType: "Lesson",
      targetId: lesson.id,
      targetLabel: lesson.title,
      text: { key, params: { title: lesson.title, startsAt: lesson.startsAt, name: student.name } },
      meta: { lessonId: lesson.id, studentId: student.id },
    });
  };

  /** A sign-up row: no items yet, the set counts as composed so the board never shows a running generation. */
  const readyParticipant = (lessonId: string, studentId: string, now: string): LessonParticipant => ({
    id: store.nextId("lp"),
    lessonId,
    studentId,
    attendance: "UNKNOWN",
    speed: null,
    planParams: null,
    issuedAssignmentId: null,
    issuedAt: null,
    planSummary: null,
    planGeneratedAt: now,
    planError: null,
    joinedAt: null,
    queueOrder: null,
    helpedAt: null,
    callRemovedAt: null,
    createdAt: now,
    updatedAt: now,
  });

  /** One row of `getScheduleLessons` for a STUDENT viewer (92 R9: `lead: null`, `canOpenBoard: false`). */
  const scheduleRow = (lesson: Lesson, studentId: string, now: number): ScheduleLessonDto => {
    const status = deriveScheduledLessonStatus(lesson, now);
    const enrolled = q.participantOf(lesson.id, studentId) !== undefined;
    const taken = store.participants.by("lessonId", lesson.id).length;
    // A lesson a developer set up for himself has no "teacher leader": his name is not shown.
    const primary = q.user(lesson.teacherId);
    const teacherNames = [
      ...(primary && primary.role === "TEACHER" ? [primary.name] : []),
      ...q.coTeacherIds(lesson.id).flatMap((id) => {
        const coTeacher = q.user(id);
        return coTeacher && id !== lesson.teacherId ? [coTeacher.name] : [];
      }),
    ];
    // An enrolled student sees the lesson's topic and the topics of his own set (never the numbers before the start).
    const participant = enrolled ? q.participantOf(lesson.id, studentId) : undefined;
    const topicRef = (topicId: string | null | undefined) => {
      const topic = q.topic(topicId);
      return topic ? { id: topic.id, title: topic.title } : null;
    };
    const topicTitles = participant
      ? lessonTopicTitles(
          topicRef(lesson.topicId),
          q.items(participant.id).flatMap((item) => {
            const topic = topicRef(q.number(item.homeworkNumberId)?.topicId);
            return topic ? [topic] : [];
          }),
        )
      : [];
    return {
      id: lesson.id,
      ...ctx.titles.naming(lesson),
      startsAt: lesson.startsAt ?? "",
      durationMinutes: lesson.durationMinutes,
      status,
      openForWork: deriveLessonStatus(lesson, now) === "ACTIVE",
      isOpen: lesson.isOpen,
      hasTeacher: lesson.teacherId !== null,
      teacherNames,
      capacity: lesson.capacity,
      taken,
      signup: lesson.isOpen
        ? resolveSignupState({ status, capacity: lesson.capacity, taken, enrolled, joinRequest: q.joinRequestOf(lesson.id, studentId)?.status ?? null })
        : null,
      enrolled,
      lead: null,
      canOpenBoard: false,
      otherTeacherNames: teacherNames,
      studentNames: [],
      topicTitles,
      // More seats than a call holds: he should know it before he signs up. An unlimited lesson, too.
      callSeatsShort: lesson.isOpen && seatsExceedCall(lesson.capacity ?? Number.POSITIVE_INFINITY, ctx.lessonCalls.isOnFor(q.leaderIds(lesson))),
      // The PDF of the closed board: only of a lesson the student took part in (96 R27).
      boardPdfUntil: enrolled && status === "FINISHED" ? ctx.board.pdfUntil(lesson.id) : null,
      manage: null,
    };
  };

  return {
    async getHomeworkDeadlines() {
      const student = auth.requireStudent();

      // `createdAt` asc; the id breaks a tie the same way `q.homeworkOrderInTopic` does, so «ДЗ N» agrees with
      // the full homework list of the `studentWork` member.
      const assignments = ctx.q
        .homeworksOfStudent(student.id)
        .sort((left, right) => left.createdAt.localeCompare(right.createdAt) || left.id.localeCompare(right.id));
      const statuses = ctx.q.statusMap(student.id);
      const orderByTopic = new Map<string, number>();

      const items: HomeworkDeadlineSummary[] = assignments.map((assignment) => {
        // N counts the student's assignments of the topic one by one, titled ones included.
        const orderInTopic = (orderByTopic.get(assignment.topicId) ?? 0) + 1;
        orderByTopic.set(assignment.topicId, orderInTopic);

        const links = store.homeworkNumbers.by("assignmentId", assignment.id);
        let solvedCount = 0;
        let mistakesCount = 0;
        for (const link of links) {
          // The CURRENT colour of the number: it is shared by every homework that contains the number.
          const status = statuses.get(link.homeworkNumberId);
          if (status === "GREEN" || status === "YELLOW") solvedCount += 1;
          if (status === "YELLOW") mistakesCount += 1;
        }

        const { mainTopicTitle, topicTitle } = ctx.q.homeworkTopics(assignment);
        return {
          id: assignment.id,
          title: assignment.title?.trim() || null,
          orderInTopic,
          mainTopicTitle,
          topicTitle,
          // Sent as stored: a homework without a deadline is in the list, the client leaves it out of the calendar.
          deadlineAt: assignment.deadlineAt,
          totalNumbers: links.length,
          solvedCount,
          mistakesCount,
          handedIn: q.isHandedIn(assignment.id),
        };
      });

      const now = ctx.now();
      return { serverNow: new Date(now).toISOString(), today: mskToday(now), aiMode: ctx.ai.mode(student.id, "homework"), items };
    },

    async getTheoryLibrary() {
      auth.requireStudent();

      // One list for every student: topics in display order, only those that have a theory file.
      const topics: TheoryLibraryResponse["topics"] = [];
      for (const topic of ctx.q.topicsOrdered()) {
        const theoryFile = ctx.files.storedRef(topic.theoryFileId);
        if (theoryFile) topics.push({ id: topic.id, title: topic.title, description: topic.description, theoryFile });
      }
      return { topics };
    },

    async getNumberDetail(number) {
      const student = auth.requireStudent();

      // The site page: `decodeURIComponent(param).trim()` must be digits, anything else is not a number.
      // SPEC-GAP: 02 §6.6 gives `400 invalidNumber` for "not digits" only. Unlike the number search there is
      // no 20-digit cap here, and "0" / "000" are digits that match no number (404), as on the site page.
      const target = typeof number === "string" ? number.trim() : "";
      if (!/^\d+$/.test(target)) {
        return errors.fail({ status: 400, code: "invalidNumber", message: (dict) => dict.apiStudent.findNumber.invalidNumber });
      }

      // Matched by the normalised form across ALL topics (not only assigned homework); the first topic in
      // display order wins when several topics carry the number.
      const found = ctx.q.findNumberByLabel(target);
      const topic = found ? ctx.q.topic(found.topicId) : undefined;
      if (!found || !topic) throw errors.notFound("numberNotFound", (dict) => dict.apiStudent.findNumber.notFound);

      // Own row only; a number the student never touched has none.
      const row = ctx.q.status(student.id, found.id);

      // A projection: the answer, the answer file and the planner's minutes never reach a student.
      return {
        topic: { id: topic.id, title: topic.title, description: topic.description, tasksFile: ctx.files.storedRef(topic.homeworkFileId) },
        number: {
          id: found.id,
          number: found.number,
          conditionLatex: found.conditionLatex,
          status: row?.status ?? null,
          note: row?.note ?? "",
          deadlineAt: row?.deadlineAt ?? null,
          statusUpdatedAt: row?.updatedAt ?? null,
        },
        // False only on a database without the `note` column; the mock store always has it.
        notesEnabled: true,
        aiMode: ctx.ai.mode(student.id, "homework"),
      };
    },

    async saveNumberNote(homeworkNumberId, note, signal) {
      // A request cancelled before it was sent (a newer keystroke superseded it) never reaches the server.
      ctx.throwIfAborted(signal);
      const student = auth.requireStudent();
      ctx.limits.enforce("api:student-status");

      // The typed method sends `{ note }`. If a caller hands over a whole body object instead, it is read as
      // the body, so the server rule "a `status` key is refused" stays enforced: the colour is set by the
      // automatic check or by the teacher, never by the student.
      const rawNote: unknown = note;
      if (isRecord(rawNote) && Object.prototype.hasOwnProperty.call(rawNote, "status")) {
        return errors.fail({ status: 403, code: "statusReadOnly", message: (dict) => dict.apiStudent.topicStatus.statusReadOnly });
      }
      const body = readNoteBody(isRecord(rawNote) ? rawNote.note : rawNote);

      const numberId = ctx.validate.id(homeworkNumberId);
      if (numberId === null || !body.provided) {
        throw errors.invalidData((dict) => dict.apiStudent.topicStatus.invalidData);
      }

      // Numbers are shared: any existing number may carry a note; an unknown id is a 404.
      const number = ctx.guard.number(numberId, (dict) => dict.apiStudent.topicStatus.numberNotFound);

      const saved = clippedText(body.note, LIMITS.noteMaxLength);
      ctx.throwIfAborted(signal);

      const row = store.transaction(() => {
        // Any update of the row moves `updatedAt` (it is what `statusUpdatedAt` reports).
        const updatedAt = ctx.nowIso();
        if (saved) {
          // Creates the row with no colour when the student has none; an existing colour and deadline stay.
          return store.statuses.update(ctx.progress.ensureRow(student.id, number.id).id, { note: saved, updatedAt });
        }
        const existing = ctx.q.status(student.id, number.id);
        if (!existing) return undefined;
        const cleared = store.statuses.update(existing.id, { note: null, updatedAt });
        // The row goes only when it holds nothing at all; a row with `statusChangedAt` survives even with an
        // empty colour (a fresh manual clear protects the number from the answer of an older check).
        ctx.progress.cleanupEmptyRows(student.id, [number.id]);
        return cleared;
      });

      // The teacher's pages refresh; the student's other screens re-fetch the streak.
      ctx.emit({ kind: "student-progress-changed", studentId: student.id, topicId: number.topicId });

      return { status: row?.status ?? null, note: saved, notesEnabled: true };
    },

    // ───────────────────────────── schedule and open-lesson signups (91-sync-student §3) ─────────────────────────────

    async getSchedule(opts) {
      ctx.throwIfAborted(opts?.signal);
      const student = auth.requireStudent();
      const now = ctx.now();

      // `findScheduleRows` (lib/open-lessons-data.ts), student: LESSON kind with a time, open OR own. Past and
      // upcoming are cut separately, otherwise a busy past would push the nearest lessons out of the calendar.
      const visible = store.lessons
        .filter((lesson) => lesson.kind === "LESSON" && lesson.startsAt !== null)
        .filter((lesson) => lesson.isOpen || q.participantOf(lesson.id, student.id) !== undefined)
        .map((lesson) => ({ lesson, at: Date.parse(lesson.startsAt ?? "") }))
        .filter((entry) => Number.isFinite(entry.at));
      const byStart = (left: { lesson: Lesson; at: number }, right: { lesson: Lesson; at: number }) =>
        left.at - right.at || left.lesson.id.localeCompare(right.lesson.id);
      const past = visible
        .filter((entry) => entry.at >= now - SCHEDULE_PAST_WINDOW_MS && entry.at < now)
        .sort(byStart)
        .slice(-SCHEDULE_MAX_PAST_LESSONS);
      const upcoming = visible
        .filter((entry) => entry.at >= now)
        .sort(byStart)
        .slice(0, SCHEDULE_MAX_UPCOMING_LESSONS);

      const lessons = [...past, ...upcoming].map(({ lesson }) => scheduleRow(lesson, student.id, now));
      return { serverNow: new Date(now).toISOString(), lessons };
    },

    async signUpForLesson(lessonId) {
      const student = auth.requireStudent();
      limits.enforce("api:lesson-signups");
      const id = requireLessonId(lessonId);
      const now = ctx.now();

      // `signUpForOpenLesson`: the site runs it under the lesson row lock; the in-process mock is single-threaded.
      const lesson = q.lesson(id);
      if (!lesson || !lesson.isOpen || lesson.kind !== "LESSON" || !lesson.startsAt) throw lessonNotFound();
      if (q.participantOf(lesson.id, student.id)) return;

      const state = resolveSignupState({
        status: deriveScheduledLessonStatus(lesson, now),
        capacity: lesson.capacity,
        taken: store.participants.by("lessonId", lesson.id).length,
        enrolled: false,
        // After the start the sign-up itself is closed (only a request), so requests do not matter here.
        joinRequest: null,
      });
      if (state !== "available") {
        return state === "full"
          ? errors.fail({ status: 409, code: "lessonFull", message: (dict) => dict.apiStudent.lessonSignup.full })
          : errors.fail({ status: 409, code: "signupClosed", message: (dict) => dict.apiStudent.lessonSignup.closed });
      }

      // The participant is "ready" (`planGeneratedAt`): the leader composes the set on the board before the lesson,
      // the board must not show «ИИ подбирает…».
      store.transaction(() => {
        store.participants.insert(readyParticipant(lesson.id, student.id, ctx.nowIso()));
      });
      // The whiteboard is open already: his sheet is there for everybody at once, and the teacher has time to put the conditions on it.
      ctx.board.giveSheets(lesson.id);
      announce(lesson, student.id);
      auditSignup(lesson, student, "open_lesson.signup", "open_lesson.signed_up");
    },

    async cancelLessonSignup(lessonId) {
      const student = auth.requireStudent();
      limits.enforce("api:lesson-signups");
      const id = requireLessonId(lessonId);

      // `cancelOpenLessonSignup`: an open lesson the student takes part in, before its scheduled start.
      const lesson = q.lesson(id);
      if (!lesson || !lesson.isOpen || lesson.kind !== "LESSON") throw lessonNotFound();
      const participant = q.participantOf(lesson.id, student.id);
      if (!participant) throw lessonNotFound();
      if (deriveScheduledLessonStatus(lesson, ctx.now()) !== "PLANNED") {
        return errors.fail({ status: 409, code: "cancelClosed", message: (dict) => dict.apiStudent.lessonSignup.cancelClosed });
      }
      // The lesson opens 5 minutes before its start: a result or a hand-in in the set would go with the sign-up.
      const worked = q.items(participant.id).some((item) => item.result !== null || q.submissions(item.id).length > 0);
      if (worked) {
        return errors.fail({ status: 409, code: "cancelHasWork", message: (dict) => dict.apiStudent.lessonSignup.cancelHasWork });
      }

      // The set the leader already composed for the student goes with the participation (cascade).
      ctx.cascade.deleteParticipant(participant.id);
      // An open board of the lesson lets him go at once.
      ctx.board.recheck(lesson.id);
      announce(lesson, student.id);
      auditSignup(lesson, student, "open_lesson.signup_cancel", "open_lesson.signup_cancelled");
    },

    async requestToJoinLesson(lessonId) {
      const student = auth.requireStudent();
      limits.enforce("api:lesson-join-requests");
      const id = requireLessonId(lessonId);
      const now = ctx.now();

      // `requestToJoinOpenLesson` (lib/lesson-join-requests.ts).
      const lesson = q.lesson(id);
      if (!lesson || !lesson.isOpen || lesson.kind !== "LESSON" || !lesson.startsAt) throw lessonNotFound();
      // Already a participant (signed up before the start, or already let in): nothing to ask for.
      if (q.participantOf(lesson.id, student.id)) return;

      const request = q.joinRequestOf(lesson.id, student.id);
      // An APPROVED request without a participation: the leader removed the student later — the student may ask again.
      const joinRequest = request && request.status !== "APPROVED" ? request.status : null;
      const state = resolveSignupState({
        // By the schedule: before the start the student signs up himself, a request is only for a started lesson.
        status: deriveScheduledLessonStatus(lesson, now),
        capacity: lesson.capacity,
        taken: store.participants.by("lessonId", lesson.id).length,
        enrolled: false,
        joinRequest,
      });
      if (state === "requested") return;
      if (state !== "request") {
        if (state === "full") return errors.fail({ status: 409, code: "lessonFull", message: (dict) => dict.apiStudent.lessonJoinRequest.full });
        if (state === "declined") return errors.fail({ status: 409, code: "joinDeclined", message: (dict) => dict.apiStudent.lessonJoinRequest.declined });
        return errors.fail({ status: 409, code: "joinClosed", message: (dict) => dict.apiStudent.lessonJoinRequest.closed });
      }

      const createdAt = ctx.nowIso();
      store.transaction(() => {
        if (request) {
          store.joinRequests.update(request.id, { status: "PENDING", createdAt, decidedAt: null });
        } else {
          store.joinRequests.insert({ id: store.nextId("ljr"), lessonId: lesson.id, studentId: student.id, status: "PENDING", createdAt, decidedAt: null });
        }
      });
      // The leader's board redraws and shows the request.
      announce(lesson, student.id);
      auditSignup(lesson, student, "open_lesson.join_request", "open_lesson.join_requested");
    },

    async withdrawJoinRequest(lessonId) {
      const student = auth.requireStudent();
      limits.enforce("api:lesson-join-requests");
      const id = requireLessonId(lessonId);

      // `withdrawJoinRequest`: only a request the leader has not decided yet; anything else (a missing or not open
      // lesson included) is `409 withdrawNotFound`.
      const lesson = q.lesson(id);
      const request = lesson && lesson.isOpen ? q.joinRequestOf(lesson.id, student.id) : undefined;
      if (!lesson || !request || request.status !== "PENDING") {
        return errors.fail({ status: 409, code: "withdrawNotFound", message: (dict) => dict.apiStudent.lessonJoinRequest.withdrawNotFound });
      }

      store.transaction(() => {
        store.joinRequests.delete(request.id);
      });
      announce(lesson, student.id);
      auditSignup(lesson, student, "open_lesson.join_withdraw", "open_lesson.join_withdrawn");
    },

    async getProgressTopics(opts) {
      ctx.throwIfAborted(opts?.signal);
      const student = auth.requireStudent();

      // `getStudentProgressTopics` (site lib/platform-data.ts, 93-sync-student M7): the bank skeleton — every topic
      // in bank order with its numbers in bank order, no subject filter (`getBankSkeleton`) — folded with the
      // student's coloured marks. A cleared row (`status: null`) is not a mark.
      const skeleton = q.topicsOrdered().map((topic) => ({
        id: topic.id,
        title: topic.title,
        homeworkNumbers: q.numbersOfTopic(topic.id).map((number) => ({ id: number.id, number: number.number })),
      }));
      const marks = q
        .statusesOfStudent(student.id)
        .filter((row) => row.status !== null)
        .map((row) => ({ homeworkNumberId: row.homeworkNumberId, status: row.status }));
      return { topics: buildStudentProgressTopics(skeleton, marks) };
    },
  };
}

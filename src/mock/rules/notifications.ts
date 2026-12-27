/**
 * Notification rules — the mock `lib/notifications.ts`, the lazy parent-call summary (DEVELOPER readers only
 * since 91-sync-developer C11, one row for every student since 95-sync-shell §2.7) and the lazy developer alerts (docs/spec/01-shell-auth.md §3.6 – §3.7, §4.6 – §4.8).
 *
 * A stored row keeps the Russian snapshot (school time zone) plus `type` + `params`; a response renders the
 * text for the request language in the device time zone (92 R20) and carries the navigation `target` computed
 * from the stored site `href`.
 *
 * Links (93-sync-shell §2.2, 94 §5): homework notifications open the homework card (`homeworkHref`); lesson
 * notices (`lesson-cancelled`, `lesson-scheduled`, a declined join request) the student's deadlines list; an
 * approved join request the «Занятие» tab. Lesson notices carry `LessonTitleParams`: the Russian snapshot of the
 * title plus `autoTitle` / `subject` for an auto-titled lesson, so the reader sees the title rebuilt in his
 * language and zone. A failure to notify never fails the write that caused it.
 * `lesson-cancelled` reaches the students of an ASSIGNED lesson too (`variant: "assigned"`, 96 R39), `whiteboard-pdf` the
 * people of a closed board whose PDF was saved (95-sync-whiteboard A2).
 * `homework-submitted` (98 §6, the site's `lib/homework-submission-notify.ts`): the issuer of a homework learns that its
 * student has sent a solution. One row per homework, raised again by news; its bell rings with `notifications-changed`. A mark
 * of a teacher (`teacherMarked`, 99 §5.2) only rewrites the row: «проверено учителем», read for the one who marked.
 * `homework-reviewed` (100 §7.4, the site's `lib/homework-reviewed-notify.ts`): the pupil hears that the teacher has checked what he sent —
 * one row per homework, a new mark renews it, the last mark taken off removes it.
 * PRIVACY: parent-call comments never appear in a notification.
 */
import type {
  IsoDateTime,
  JoinDecision,
  Lesson,
  LessonTitleParams,
  Locale,
  Notification,
  NotificationItem,
  NotificationParams,
  NotificationsResponse,
  UserRole,
} from "@/api/types";
import { LIMITS } from "@/api/types";
import { submissionNoticeAction, type SubmissionNews } from "@/domain/homework-submission-notice";
import { DEVELOPER_ALERTS_THROTTLE_MS, ERRORS_JOURNAL, STALE_CHECK_AGE_MS, resolveDeveloperAlerts } from "@/domain/developer-alerts";
import { journalWhere, parseJournalFilters } from "@/domain/journal-query";
import { DAY_MS, MINUTE_MS } from "@/domain/moscow-time";
import { notificationTextFor, renderNotificationText } from "@/domain/notification-text";
import type { LessonScheduleNotice } from "@/domain/lesson-schedule-notice";
import { DEVICE_ZONE, SCHOOL_ZONE } from "@/domain/time-zone";
import { PARENT_CALL_NOTIFICATION_TYPE, summarizeDueParentCalls, type ParentCallSummary } from "@/domain/parent-call-state";
import { resolveHrefTarget } from "@/navigation/targets";

import type { MockCore } from "./core";
import {
  HOMEWORK_REVIEWED_TYPE,
  HOMEWORK_SUBMITTED_TYPE,
  describeReview,
  describeSubmission,
  homeworkNoticeHref,
  homeworkNoticeId,
  reviewedNoticeId,
  type SubmissionFacts,
} from "./homework-notice";
import type { MockQueries } from "./queries";
import type { RealtimeEventInput } from "./realtime";

export { PARENT_CALL_NOTIFICATION_TYPE };
/** The developer's bell re-evaluates the reminders at most once a minute per recipient. */
export const PARENT_CALL_ENSURE_THROTTLE_MS = MINUTE_MS;

/**
 * Site path of the summary «Пора позвонить: 27 учеников» — every student, not the favorites: the most urgent
 * stand first there. Also the key that tells the summary from the old reminders, one per student.
 */
export const PARENT_CALLS_HREF = "/developer/calls?scope=all";

/** Site path of an old per-student reminder (rows before 22.12.2026); the key that matches it to its student. */
export function parentCallHref(studentId: string): string {
  return `/developer/calls?studentId=${studentId}`;
}

/** The pre-sync path of a reminder (older rows still point at the teacher's calls page). */
export function legacyParentCallHref(studentId: string): string {
  return `/teacher/calls?studentId=${studentId}`;
}

/** Site path of every homework notification (assigned, edited, checked): the homework card (owner 09.12.2026). */
export function homeworkHref(assignmentId: string): string {
  return `/student/homeworks/${assignmentId}`;
}

/** Site path of `lesson-cancelled`, `lesson-scheduled` and a declined `lesson-join-decided`. */
export const LESSON_NOTICE_HREF = "/student/deadlines";

/** Site path of `lesson-join-decided`: approve → the «Занятие» tab, decline → the deadlines list. */
export function joinDecidedHref(decision: JoinDecision): string {
  return decision === "approve" ? "/student/lesson" : LESSON_NOTICE_HREF;
}

/**
 * The title part of a lesson notice (`LessonTitleParams`): the stored Russian snapshot, plus `autoTitle` and
 * `subject` when the lesson is auto-titled — the reader then sees the title rebuilt in his language and zone
 * (`notificationTextFor`). A teacher's own title travels as is.
 */
export function lessonTitleParams(lesson: Pick<Lesson, "title" | "autoTitle" | "subject">): LessonTitleParams {
  return lesson.autoTitle ? { title: lesson.title, autoTitle: true, subject: lesson.subject ?? "MATH" } : { title: lesson.title };
}

/** Site path of `whiteboard-pdf`: the PDF of the closed board (screen `board.pdf`). */
export function boardPdfHref(lessonId: string): string {
  return `/board/${lessonId}/pdf`;
}

/** The fields of a lesson a lesson notice reads. */
export type LessonNoticeSource = Pick<Lesson, "title" | "autoTitle" | "subject" | "startsAt">;

export type CreateNotificationInput = {
  userId: string;
  /** A `NotificationType` (`"homework-assigned"`, `"homework-checked"`, `"broadcast"`, …). */
  type: string;
  /** With params the Russian snapshot title / body are rendered automatically. */
  params?: NotificationParams | null;
  /** Required when there are no params (a developer broadcast is free text, shown as stored). */
  title?: string;
  body?: string | null;
  /** Site path (`/student/homeworks/{assignmentId}`, …) or null; the app receives the resolved `target`. */
  href?: string | null;
};

export interface MockNotifications {
  /**
   * Creates a notification for a user. Returns null — and creates nothing — when it would have no title
   * (neither `title` nor renderable params), like the site.
   */
  create(input: CreateNotificationInput): Notification | null;
  /** The wire item of a stored row: text for the request language, `target` for the recipient's role. */
  toItem(row: Notification, role: UserRole, locale?: Locale): NotificationItem;
  /** The newest 20 rows of a user, every older unread one (≤ 100 more, 98 R23) and the count of ALL unread ones. */
  list(userId: string, role: UserRole): NotificationsResponse;
  /** Marks one unread row (or all of them) read; an unknown / foreign / already read id is a no-op. Returns the unread count after. */
  markRead(userId: string, notificationId?: string): number;
  /**
   * After a REACHED call, FOR EVERY RECIPIENT: the old reminders about this student are marked read and the
   * unread summaries are recounted (one student fewer; the last one goes read).
   */
  markParentCallRemindersRead(studentId: string): void;
  /**
   * The lazy parent-call summary of a DEVELOPER — one row about every student to call (95-sync-shell §2.7, the
   * site's `ensureParentCallDueNotifications`). A new one appears only when somebody became «пора» or
   * «просрочено» after the previous one, and it replaces every unread reminder; without news the numbers of the
   * unread one are brought up to date. Throttled to one evaluation a minute per recipient.
   */
  ensureParentCallReminders(developerId: string): void;
  /** Lazy developer alerts (throttled to one evaluation per 10 minutes per developer). */
  ensureDeveloperAlerts(developerId: string): void;
  /**
   * `lesson-scheduled` («Назначено занятие» / «Занятие перенесено») to each student — the site's
   * `notifyLessonScheduled`. Decide WHETHER to send with `lessonScheduleNotice(...)` first; a lesson without
   * `startsAt` sends nothing. Never throws.
   */
  lessonScheduled(studentIds: readonly string[], lesson: LessonNoticeSource, notice: LessonScheduleNotice): void;
  /** `lesson-join-decided` to the student whose join request was decided. Never throws. */
  lessonJoinDecided(studentId: string, lesson: LessonNoticeSource, decision: JoinDecision): void;
  /**
   * `lesson-cancelled` to each student of a lesson deleted before its start. The students of an open lesson signed up
   * themselves and are asked to pick another one; an individual lesson was assigned to them (`variant: "assigned"`), so
   * the text only says for when. Never throws.
   */
  lessonCancelled(studentIds: readonly string[], lesson: LessonNoticeSource & { startsAt: IsoDateTime; isOpen: boolean }): void;
  /**
   * `whiteboard-pdf` to each of the lesson's students: the board has closed and its PDF is kept until `until`
   * (`whiteboardPdfExpiresAt`). Never throws.
   */
  whiteboardPdf(studentIds: readonly string[], lesson: LessonNoticeSource & Pick<Lesson, "id">, until: IsoDateTime): void;
  /**
   * Brings the row(s) of a homework in line with what is stored now: raised by a new photo and by a check that needs the
   * teacher, corrected in silence, or removed (`submissionNoticeAction`). Recipient — the issuer; without one, everybody who
   * starred the student. Call it AFTER the write is committed: it rings the bell. Never throws; no journal row, no limit.
   * `markedById` — who marked a number (news "marked" only; use `teacherMarked`).
   */
  homeworkSubmitted(assignmentId: string, news: SubmissionNews, markedById?: string): void;
  /**
   * A teacher marked a number of a student (the site's `noteTeacherMark`): the rows of the homeworks with this number that have
   * photos or a finished check stop calling to check it — «проверено учителем» when he has seen every photo; his own row is read
   * then. Never makes or raises a row. Call it after the transaction and the emit of the mark. Never throws.
   */
  teacherMarked(studentId: string, homeworkNumberId: string, markedById: string): void;
  /**
   * «Учитель проверил ДЗ» to the pupil: a teacher has set or taken off a mark. `markedIn` — on the card of which homework; null — not on a card
   * (a lesson, the theory): then of every homework of his with this number. One row per homework: other figures renew it — unread, with the
   * time of now —, the same ones are silent, none left removes it. Call it right after `teacherMarked`; a mark on the board of a lesson does
   * not come here. Rings the pupil's bell alone; no reminder, no journal row. Never throws.
   */
  homeworkReviewed(studentId: string, homeworkNumberId: string, markedIn: string | null): void;
  /**
   * Removes the rows that have nothing to say any more: the homework is gone (cancelled, its topic or student deleted), or
   * it has neither photos nor a finished check; with it goes «Учитель проверил ДЗ» of the pupil. Call it after the write, like
   * `homeworkSubmitted`. Never throws.
   */
  pruneHomeworkSubmitted(): void;
  /** Forgets the throttling marks (after a reset of the dataset). */
  resetThrottles(): void;
}

export function createNotifications(core: MockCore, q: MockQueries, { emit }: { emit: (event: RealtimeEventInput) => void }): MockNotifications {
  const { store } = core;
  const parentCallRuns = new Map<string, number>();
  const developerAlertRuns = new Map<string, number>();

  const create = (input: CreateNotificationInput): Notification | null => {
    // The stored snapshot is Russian in the school's zone, like the site's default-zone snapshot.
    const rendered = input.params ? renderNotificationText(input.type, input.params, "ru", SCHOOL_ZONE) : null;
    const title = input.title ?? rendered?.title;
    if (!title) return null;
    return store.notifications.insert({
      id: store.nextId("ntf"),
      userId: input.userId,
      type: input.type,
      title,
      body: input.body ?? rendered?.body ?? null,
      href: input.href ?? null,
      params: input.params ?? null,
      readAt: null,
      createdAt: core.nowIso(),
    });
  };

  const toItem = (row: Notification, role: UserRole, locale: Locale = core.locale()): NotificationItem => {
    const text = notificationTextFor({ type: row.type, title: row.title, body: row.body, params: row.params }, locale, DEVICE_ZONE);
    return {
      id: row.id,
      type: row.type,
      title: text.title,
      body: text.body,
      params: row.params,
      href: row.href,
      target: resolveHrefTarget(row.href, role),
      readAt: row.readAt,
      createdAt: row.createdAt,
    };
  };

  const unreadCount = (userId: string) => store.notifications.by("userId", userId).filter((row) => row.readAt === null).length;

  /** A notice is an addition to the write: its failure is swallowed (the site's `.catch(() => undefined)`). */
  const quietly = (run: () => void): void => {
    try {
      run();
    } catch {
      // The student still sees the change in the schedule and on the lesson tab.
    }
  };

  /** The bells of these users are read again; the pages under them are not. */
  const ringBells = (userIds: Iterable<string>): void => {
    for (const userId of new Set(userIds)) emit({ kind: "notifications-changed", userId });
  };

  const doneChecks = (assignmentId: string) =>
    q
      .homeworkChecks(assignmentId)
      .filter((check) => check.status === "DONE")
      .sort((left, right) => right.createdAt.localeCompare(left.createdAt) || right.id.localeCompare(left.id));

  /** What is stored about the solution of a homework now; null — the homework (or its student) is gone. */
  const submissionFacts = (assignmentId: string): (SubmissionFacts & { studentId: string; issuedById: string | null }) | null => {
    const assignment = q.homework(assignmentId);
    const student = q.student(assignment?.studentId);
    if (!assignment || !student) return null;
    const checks = doneChecks(assignmentId).map((check) => ({
      checkedAt: check.checkedAt ? new Date(check.checkedAt) : null,
      results: q.checkResults(check.id).map(({ homeworkNumberId, verdict }) => ({ homeworkNumberId, verdict })),
    }));
    const numberIds = store.homeworkNumbers.by("assignmentId", assignmentId).map((link) => link.homeworkNumberId);
    const markedAt = new Map<string, Date | null>();
    for (const { homeworkNumberId } of checks.flatMap((check) => check.results)) {
      const changedAt = q.status(student.id, homeworkNumberId)?.statusChangedAt;
      markedAt.set(homeworkNumberId, changedAt ? new Date(changedAt) : null);
    }
    return {
      assignmentId,
      studentId: student.id,
      issuedById: assignment.issuedById,
      studentName: student.name,
      title: assignment.title,
      order: q.homeworkOrderInTopic(assignment),
      topics: q.homeworkTopics(assignment).topicTitle,
      numberIds,
      attachedAt: q.homeworkPhotos(assignmentId).map((photo) => new Date(photo.createdAt)),
      teacherMarks: q.teacherMarks(student.id, numberIds),
      checks,
      markedAt,
    };
  };

  /** Who must be called now, over every student of the platform; `lastSummaryAt` decides whether there is news. */
  const parentCallSummary = (lastSummaryAt: Date | null): ParentCallSummary => {
    const anchors = q.allStudents().map((student) => {
      // Calls come newest first; NO_ANSWER never moves the anchor.
      const lastReached = q.callsOfStudent(student.id).find((call) => call.outcome === "REACHED");
      return { createdAt: new Date(student.createdAt), lastReachedAt: lastReached ? new Date(lastReached.calledAt) : null };
    });
    return summarizeDueParentCalls(anchors, lastSummaryAt, core.nowDate());
  };

  const summaryParams = ({ total, overdue }: ParentCallSummary) => ({ count: total, overdue });

  /** The numbers of an unread summary are those of now; nobody left to call → it goes read. */
  const refreshUnreadSummaries = (summary: ParentCallSummary, recipientId?: string): void => {
    const params = summaryParams(summary);
    const text = renderNotificationText(PARENT_CALL_NOTIFICATION_TYPE, params, "ru", SCHOOL_ZONE);
    for (const row of store.notifications.all()) {
      if (row.type !== PARENT_CALL_NOTIFICATION_TYPE || row.href !== PARENT_CALLS_HREF || row.readAt !== null) continue;
      if (recipientId !== undefined && row.userId !== recipientId) continue;
      store.notifications.update(row.id, summary.total === 0 ? { readAt: core.nowIso() } : { params, ...text });
    }
  };

  const homeworkSubmitted: MockNotifications["homeworkSubmitted"] = (assignmentId, news, markedById) => {
    quietly(() => {
      const facts = submissionFacts(assignmentId);
      // The homework was cancelled meanwhile: its late news does not bring the row back.
      if (!facts) return;
      const recipients = facts.issuedById === null ? store.favorites.by("studentId", facts.studentId).map((row) => row.teacherId) : [facts.issuedById];
      const { lastCheck, params } = describeSubmission(facts);
      const text = { params, ...renderNotificationText(HOMEWORK_SUBMITTED_TYPE, params, "ru", SCHOOL_ZONE)! };
      const changed: string[] = [];
      for (const recipient of recipients.map((id) => q.user(id))) {
        if (!recipient) continue;
        const id = homeworkNoticeId(assignmentId, recipient.id);
        const existing = store.notifications.get(id);
        const readAt = existing?.readAt ? new Date(existing.readAt) : null;
        const action = submissionNoticeAction(news, { attachedPhotos: facts.attachedAt.length, lastCheck, existing: existing ? { readAt } : null });
        if (action === "none") continue;
        if (action === "remove") {
          store.notifications.delete(id);
        } else if (action === "update") {
          // He marked it himself and nothing is left to check: his row is read.
          const done = params.reviewed === true && !params.uncertain;
          const seen = done && recipient.id === markedById && readAt === null ? { readAt: core.nowIso() } : null;
          // The second mark in a row changes nothing: the bell is not rung.
          if (!seen && existing?.title === text.title && existing.body === text.body) continue;
          store.notifications.update(id, { ...text, ...seen });
        } else {
          const raised = { ...text, readAt: null, createdAt: core.nowIso() };
          if (existing) store.notifications.update(id, raised);
          else
            store.notifications.insert({
              id,
              userId: recipient.id,
              type: HOMEWORK_SUBMITTED_TYPE,
              href: homeworkNoticeHref(recipient.role, facts.studentId, assignmentId),
              ...raised,
            });
        }
        changed.push(recipient.id);
      }
      ringBells(changed);
    });
  };

  return {
    create,
    toItem,
    lessonScheduled(studentIds, lesson, notice) {
      const startsAt = lesson.startsAt;
      if (!startsAt) return;
      for (const userId of studentIds) {
        quietly(() => {
          create({
            userId,
            type: "lesson-scheduled",
            params: { ...lessonTitleParams(lesson), startsAt, ...(notice === "moved" ? { variant: "moved" as const } : {}) },
            href: LESSON_NOTICE_HREF,
          });
        });
      }
    },
    lessonJoinDecided(studentId, lesson, decision) {
      quietly(() => {
        create({
          userId: studentId,
          type: "lesson-join-decided",
          params: { ...lessonTitleParams(lesson), decision, ...(lesson.startsAt ? { startsAt: lesson.startsAt } : {}) },
          href: joinDecidedHref(decision),
        });
      });
    },
    lessonCancelled(studentIds, lesson) {
      for (const userId of studentIds) {
        quietly(() => {
          create({
            userId,
            type: "lesson-cancelled",
            params: { ...lessonTitleParams(lesson), startsAt: lesson.startsAt, ...(lesson.isOpen ? {} : { variant: "assigned" as const }) },
            href: LESSON_NOTICE_HREF,
          });
        });
      }
    },
    whiteboardPdf(studentIds, lesson, until) {
      for (const userId of studentIds) {
        quietly(() => {
          create({
            userId,
            type: "whiteboard-pdf",
            params: { ...lessonTitleParams(lesson), ...(lesson.startsAt ? { startsAt: lesson.startsAt } : {}), until },
            href: boardPdfHref(lesson.id),
          });
        });
      }
    },
    homeworkSubmitted,
    teacherMarked(studentId, homeworkNumberId, markedById) {
      quietly(() => {
        for (const { assignmentId } of store.homeworkNumbers.by("homeworkNumberId", homeworkNumberId)) {
          if (q.homework(assignmentId)?.studentId !== studentId) continue;
          if (q.homeworkPhotos(assignmentId).length === 0 && doneChecks(assignmentId).length === 0) continue;
          homeworkSubmitted(assignmentId, "marked", markedById);
        }
      });
    },
    homeworkReviewed(studentId, homeworkNumberId, markedIn) {
      quietly(() => {
        let changed = false;
        for (const { assignmentId } of store.homeworkNumbers.by("homeworkNumberId", homeworkNumberId)) {
          if (markedIn !== null && assignmentId !== markedIn) continue;
          const facts = submissionFacts(assignmentId);
          if (!facts || facts.studentId !== studentId) continue;
          const id = reviewedNoticeId(assignmentId);
          const params = describeReview(facts);
          const existing = store.notifications.get(id);
          if (params === null) {
            if (!existing) continue;
            store.notifications.delete(id);
          } else {
            const text = renderNotificationText(HOMEWORK_REVIEWED_TYPE, params, "ru", SCHOOL_ZONE)!;
            // The same mark once more: he is told nothing new.
            if (existing?.body === text.body) continue;
            const raised = { ...text, params, readAt: null, createdAt: core.nowIso() };
            if (existing) store.notifications.update(id, raised);
            else store.notifications.insert({ id, userId: studentId, type: HOMEWORK_REVIEWED_TYPE, href: homeworkHref(assignmentId), ...raised });
          }
          changed = true;
        }
        if (changed) ringBells([studentId]);
      });
    },
    pruneHomeworkSubmitted() {
      quietly(() => {
        const gone = store.notifications.filter((row) => {
          // The id of the homework is in the id of the row.
          if (row.type === HOMEWORK_REVIEWED_TYPE) return !q.homework(row.id.slice(HOMEWORK_REVIEWED_TYPE.length + 1));
          if (row.type !== HOMEWORK_SUBMITTED_TYPE) return false;
          const assignmentId = row.params?.assignmentId;
          if (typeof assignmentId !== "string" || !q.homework(assignmentId)) return true;
          return q.homeworkPhotos(assignmentId).length === 0 && doneChecks(assignmentId).length === 0;
        });
        for (const row of gone) store.notifications.delete(row.id);
        ringBells(gone.map((row) => row.userId));
      });
    },
    list(userId, role) {
      const rows = q.notificationsOfUser(userId);
      const latest = rows.slice(0, LIMITS.notificationsReturned);
      // Every unread row is shown: a class sends more solutions over a weekend than the newest 20 hold, and the counter
      // would count what the list has not (98 R23).
      const older = rows.slice(LIMITS.notificationsReturned).filter((row) => row.readAt === null).slice(0, LIMITS.olderUnreadNotificationsReturned);
      return { notifications: [...latest, ...older].map((row) => toItem(row, role)), unreadCount: unreadCount(userId) };
    },
    markRead(userId, notificationId) {
      const readAt = core.nowIso();
      for (const row of store.notifications.by("userId", userId)) {
        if (row.readAt !== null) continue;
        if (notificationId !== undefined && row.id !== notificationId) continue;
        store.notifications.update(row.id, { readAt });
      }
      return unreadCount(userId);
    },
    markParentCallRemindersRead(studentId) {
      const hrefs = new Set([parentCallHref(studentId), legacyParentCallHref(studentId)]);
      const readAt = core.nowIso();
      for (const row of store.notifications.all()) {
        if (row.type === PARENT_CALL_NOTIFICATION_TYPE && row.href !== null && hrefs.has(row.href) && row.readAt === null) {
          store.notifications.update(row.id, { readAt });
        }
      }
      refreshUnreadSummaries(parentCallSummary(null));
    },
    ensureParentCallReminders(developerId) {
      if (q.user(developerId)?.role !== "DEVELOPER") return;
      const now = core.now();
      const lastRun = parentCallRuns.get(developerId);
      if (lastRun !== undefined && now - lastRun < PARENT_CALL_ENSURE_THROTTLE_MS) return;
      parentCallRuns.set(developerId, now);

      // Newest first: the first row is the previous summary, read or not.
      const reminders = q.notificationsOfUser(developerId).filter((row) => row.type === PARENT_CALL_NOTIFICATION_TYPE);
      const last = reminders.find((row) => row.href === PARENT_CALLS_HREF);
      const summary = parentCallSummary(last ? new Date(last.createdAt) : null);
      if (!summary.hasNews) {
        refreshUnreadSummaries(summary, developerId);
        return;
      }

      // One stays unread: the new summary replaces the previous one and the old reminders, one per student.
      const readAt = core.nowIso();
      for (const row of reminders) {
        if (row.readAt === null) store.notifications.update(row.id, { readAt });
      }
      create({ userId: developerId, type: PARENT_CALL_NOTIFICATION_TYPE, params: summaryParams(summary), href: PARENT_CALLS_HREF });
    },
    ensureDeveloperAlerts(developerId) {
      const now = core.now();
      const lastRun = developerAlertRuns.get(developerId);
      if (lastRun !== undefined && now - lastRun < DEVELOPER_ALERTS_THROTTLE_MS) return;
      developerAlertRuns.set(developerId, now);

      const lastSentAt: Partial<Record<string, Date>> = {};
      for (const row of q.notificationsOfUser(developerId)) {
        // Newest first: the first row of a type is the latest alert of that type.
        if (row.type.startsWith("dev_") && lastSentAt[row.type] === undefined) lastSentAt[row.type] = new Date(row.createdAt);
      }
      const dayAgo = new Date(now - DAY_MS).toISOString();
      // «Только сбои сайта»: the number and the list behind the link are one selection of the journal (99 §5.3).
      const failed = store.auditLogs.filter(journalWhere(parseJournalFilters(ERRORS_JOURNAL), now));
      const lastErrorsAlert = lastSentAt.dev_errors?.toISOString();
      const staleBefore = new Date(now - STALE_CHECK_AGE_MS).toISOString();

      const alerts = resolveDeveloperAlerts({
        failedCount: failed.length,
        failedSinceLastAlert: lastErrorsAlert ? failed.filter((row) => row.createdAt > lastErrorsAlert).length : failed.length,
        checksLastDay: store.homeworkChecks.count((check) => check.createdAt >= dayAgo),
        aiDailyLimit: store.settings.aiDailyLimit,
        // A check that still has its deferred step waits its turn (the site's queue of this process), it is not stuck.
        staleCheckCount: store.homeworkChecks.count(
          (check) => (check.status === "PENDING" || check.status === "CHECKING") && check.createdAt < staleBefore && store.jobs.by("refId", check.id).length === 0,
        ),
        storageBytes: store.files.all().reduce((total, file) => total + file.size, 0),
        lastSentAt,
        now: new Date(now),
      });
      for (const alert of alerts) {
        create({ userId: developerId, type: alert.type, params: alert.params, href: alert.href });
      }
    },
    resetThrottles() {
      parentCallRuns.clear();
      developerAlertRuns.clear();
    },
  };
}

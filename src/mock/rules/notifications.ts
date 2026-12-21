/**
 * Notification rules — the mock `lib/notifications.ts`, the lazy parent-call reminders (DEVELOPER readers only
 * since 91-sync-developer C11) and the lazy developer alerts (docs/spec/01-shell-auth.md §3.6 – §3.7, §4.6 – §4.8).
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
import { DEVELOPER_ALERTS_THROTTLE_MS, STALE_CHECK_AGE_MS, resolveDeveloperAlerts } from "@/domain/developer-alerts";
import { DAY_MS, MINUTE_MS } from "@/domain/moscow-time";
import { notificationTextFor, renderNotificationText } from "@/domain/notification-text";
import type { LessonScheduleNotice } from "@/domain/lesson-schedule-notice";
import { DEVICE_ZONE, SCHOOL_ZONE } from "@/domain/time-zone";
import { PARENT_CALL_OVERDUE_DAYS, resolveParentCallReminder, shouldCreateParentCallNotification } from "@/domain/parent-call-state";
import { resolveHrefTarget } from "@/navigation/targets";

import type { MockCore } from "./core";
import type { MockQueries } from "./queries";

export const PARENT_CALL_NOTIFICATION_TYPE = "parent_call_due";
/** The developer's bell re-evaluates the reminders at most once a minute per recipient. */
export const PARENT_CALL_ENSURE_THROTTLE_MS = MINUTE_MS;

/** Site path a parent-call reminder points at; also the key that matches a reminder to its student. */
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
  /** Newest 20 rows of a user plus the count of ALL unread ones. */
  list(userId: string, role: UserRole): NotificationsResponse;
  /** Marks one unread row (or all of them) read; an unknown / foreign / already read id is a no-op. Returns the unread count after. */
  markRead(userId: string, notificationId?: string): number;
  /** Marks the unread parent-call reminders about one student read FOR EVERY RECIPIENT (after a REACHED call). */
  markParentCallRemindersRead(studentId: string): void;
  /** Lazy parent-call reminders of a DEVELOPER about every student (throttled to one evaluation a minute per recipient). */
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
  /** `lesson-cancelled` to each signed-up student of an open lesson deleted before its start. Never throws. */
  lessonCancelled(studentIds: readonly string[], lesson: LessonNoticeSource & { startsAt: IsoDateTime }): void;
  /** Forgets the throttling marks (after a reset of the dataset). */
  resetThrottles(): void;
}

export function createNotifications(core: MockCore, q: MockQueries): MockNotifications {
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
          create({ userId, type: "lesson-cancelled", params: { ...lessonTitleParams(lesson), startsAt: lesson.startsAt }, href: LESSON_NOTICE_HREF });
        });
      }
    },
    list(userId, role) {
      const rows = q.notificationsOfUser(userId).slice(0, LIMITS.notificationsReturned);
      return { notifications: rows.map((row) => toItem(row, role)), unreadCount: unreadCount(userId) };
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
    },
    ensureParentCallReminders(developerId) {
      if (q.user(developerId)?.role !== "DEVELOPER") return;
      const now = core.now();
      const lastRun = parentCallRuns.get(developerId);
      if (lastRun !== undefined && now - lastRun < PARENT_CALL_ENSURE_THROTTLE_MS) return;
      parentCallRuns.set(developerId, now);

      const existing = q.notificationsOfUser(developerId).filter((row) => row.type === PARENT_CALL_NOTIFICATION_TYPE);
      for (const student of q.allStudents()) {
        // Anchor = the latest REACHED call, else the student's creation; NO_ANSWER never moves it.
        const lastReached = q.callsOfStudent(student.id).find((call) => call.outcome === "REACHED");
        const lastReachedAt = lastReached ? new Date(lastReached.calledAt) : null;
        const studentCreatedAt = new Date(student.createdAt);
        const reminder = resolveParentCallReminder({ lastReachedAt, studentCreatedAt, now: new Date(now) });
        const anchorAt = lastReachedAt ?? studentCreatedAt;
        const href = parentCallHref(student.id);
        const last = existing.find((row) => row.href === href);

        const needed = shouldCreateParentCallNotification({
          reminderState: reminder.state,
          anchorAt,
          overdueAt: new Date(anchorAt.getTime() + PARENT_CALL_OVERDUE_DAYS * DAY_MS),
          lastNotificationCreatedAt: last ? new Date(last.createdAt) : null,
        });
        if (!needed) continue;

        create({
          userId: developerId,
          type: PARENT_CALL_NOTIFICATION_TYPE,
          params: { state: reminder.state, name: student.name, days: reminder.daysSinceAnchor, hasReachedCall: reminder.hasReachedCall },
          href,
        });
      }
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
      const failed = store.auditLogs.filter((row) => row.outcome === "failed" && row.createdAt >= dayAgo);
      const lastErrorsAlert = lastSentAt.dev_errors?.toISOString();
      const staleBefore = new Date(now - STALE_CHECK_AGE_MS).toISOString();

      const alerts = resolveDeveloperAlerts({
        failedCount: failed.length,
        failedSinceLastAlert: lastErrorsAlert ? failed.filter((row) => row.createdAt > lastErrorsAlert).length : failed.length,
        checksLastDay: store.homeworkChecks.count((check) => check.createdAt >= dayAgo),
        aiDailyLimit: store.settings.aiDailyLimit,
        staleCheckCount: store.homeworkChecks.count((check) => (check.status === "PENDING" || check.status === "CHECKING") && check.createdAt < staleBefore),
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

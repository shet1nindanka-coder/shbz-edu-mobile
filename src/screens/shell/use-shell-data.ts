// Data the shell keeps for every signed-in user (00 §3.2 "Background calls"): the bell and, for a
// student, the streak. Both are refreshed by the realtime bridge; screens read them through these hooks.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useRef } from 'react';

import { qk, useApi } from '@/api';
import type { NotificationItem, NotificationsResponse } from '@/api/types';
import { checkedHomeworkIds } from '@/domain/check-record';
import { correctedNow } from '@/domain/server-clock';
import { mskToday } from '@/domain/moscow-time';
import { useI18n } from '@/i18n';
import { getAppRuntime, useBellRows, useCurrentUser, useKeptCheckRecords, useLessonMoves, useRole, useSession } from '@/providers';
import { useNowTick } from '@/services/clock';
import { liveLessonQuery } from '@/services/live-lesson';

import { bellNews } from './bell-news';
import {
  bellHomeworkName,
  homeworkChange,
  homeworkNews,
  toldCheck,
  newsKey,
  unreadOfHomework,
  unreadOfLesson,
  type BellHomework,
  type BellLessons,
  type StudentRowContext,
  type HomeworkChange,
  type HomeworkNews,
} from './notification-row';

const NOTIFICATIONS_KEY = qk('shell', 'listNotifications');

/**
 * The newest 20 notifications with every older unread one, and the count of all unread ones. Fetched when the shell mounts,
 * when the panel opens, on return to the foreground, after a gap in the realtime stream, when the user's own rows change
 * (`notifications-changed`, 98 §6) and — for a student — after every event addressed to him (95-sync-shell §2.8). A failed
 * refresh is silent: the previous list stays.
 */
export function useNotifications() {
  const api = useApi();
  const { status } = useSession();
  return useQuery({
    queryKey: NOTIFICATIONS_KEY,
    queryFn: () => api.shell.listNotifications(),
    enabled: status === 'signedIn',
  });
}

/** Start of this run: rows that were read before it came from the disk. */
const RUN_STARTED_AT = Date.now();

/**
 * The bell of a header: how much is unread, and whether that is known — `armed`, the list has been read in this run. The counter jumps when it grows from
 * then on, the first piece of news of all included; what it shows at a start, off the disk or as the first answer, is no growth. What comes while the bell is
 * closed is kept for its opening (`bellNews`). Every section has a header of its own, and the one that sees a row first has it noted.
 */
export function useBell(): { unread: number; armed: boolean } {
  const { id } = useCurrentUser();
  const { data, dataUpdatedAt } = useNotifications();
  const rows = data?.notifications;
  const armed = rows !== undefined && dataUpdatedAt >= RUN_STARTED_AT;
  useEffect(() => {
    if (armed) bellNews.read(`${id}|${getAppRuntime().sessionGeneration()}`, rows);
  }, [armed, id, rows]);
  return { unread: data?.unreadCount ?? 0, armed };
}

/** The deadlines the app has read, for the name of a homework and for the server's clock: this observer never fetches. */
function useCachedDeadlines() {
  const api = useApi();
  return useQuery({
    queryKey: qk('studentStudy', 'getHomeworkDeadlines'),
    queryFn: () => api.studentStudy.getHomeworkDeadlines(),
    enabled: false,
  });
}

/** Now on the server, to the minute: the answers of the shell have no `serverNow`, the deadlines have. */
function useShellNow(): number {
  const deadlines = useCachedDeadlines();
  const deviceNow = useNowTick(60_000);
  return correctedNow(deadlines.data?.serverNow, deadlines.dataUpdatedAt, deviceNow);
}

/** «новое», «изменено» and a check that is over, by homework: what the bell has unread about them. Asks nothing. */
export function useHomeworkNews(): ReadonlyMap<string, HomeworkNews> {
  return homeworkNews(useBellRows() ?? []);
}

/** What the teacher has changed in this homework within a day, read or not; null — nothing. Asks nothing. */
export function useHomeworkChange(assignmentId: string): HomeworkChange | null {
  const { locale, zone } = useI18n();
  const now = useShellNow();
  return homeworkChange(useBellRows() ?? [], assignmentId, now, locale, zone);
}

/**
 * The student's homeworks for the rows of the bell: their names, from the deadlines the app has read, and the ends of their checks,
 * as the device keeps them (`useCheckRecords`). Asks nothing.
 */
export function useBellHomeworks(rows: readonly NotificationItem[]): Pick<StudentRowContext, 'homeworks' | 'homeworksAsOf'> {
  const { dict, locale, m } = useI18n();
  const deadlines = useCachedDeadlines().data;
  const names = deadlines?.items ?? [];
  const records = useKeptCheckRecords(checkedHomeworkIds(rows));
  const homeworks: ReadonlyMap<string, BellHomework> = new Map(
    names.map((item) => [
      item.id,
      {
        ...bellHomeworkName(item, dict.planner.lessonBoard.topicMore, locale),
        checks: records.get(item.id)?.map((record) => toldCheck(record, m.studentWork.check)),
        left: { left: item.totalNumbers - item.solvedCount, total: item.totalNumbers },
      },
    ]),
  );
  return { homeworks, homeworksAsOf: deadlines && Date.parse(deadlines.serverNow) };
}

/** Marks one row of the bell read, or all of them (no id): at once on the screen, a failure is ignored as on the site. */
export function useMarkNotificationsRead() {
  const api = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (notificationId?: string) => api.shell.markNotificationsRead(notificationId ? { notificationId } : {}),
    onMutate: async (notificationId) => {
      // The sheet's opening refetch may still be in flight: its answer was read before this write and would
      // overwrite the optimistic rows with unread ones, while onSuccess zeroes the count and hides the button.
      await queryClient.cancelQueries({ queryKey: NOTIFICATIONS_KEY });
      const now = new Date().toISOString();
      queryClient.setQueryData<NotificationsResponse>(NOTIFICATIONS_KEY, (current) => {
        if (!current) return current;
        const wasUnread = notificationId
          ? current.notifications.some((item) => item.id === notificationId && item.readAt === null)
          : true;
        return {
          notifications: current.notifications.map((item) =>
            item.readAt === null && (!notificationId || item.id === notificationId) ? { ...item, readAt: now } : item,
          ),
          unreadCount: notificationId ? Math.max(0, current.unreadCount - (wasUnread ? 1 : 0)) : 0,
        };
      });
    },
    onSuccess: ({ unreadCount }) => {
      // The server's count covers rows beyond the ones shown.
      queryClient.setQueryData<NotificationsResponse>(NOTIFICATIONS_KEY, (current) => (current ? { ...current, unreadCount } : current));
    },
    // A read that starts after the write is consistent with it (and restores the list a cancelled refetch
    // did not deliver). Not waited for: without a connection it stands still, and so would the mutation.
    onSettled: () => void queryClient.invalidateQueries({ queryKey: NOTIFICATIONS_KEY }),
  });
}

/** Marks the rows of the bell that `seenOf` names read. Each piece of news is told to the server once: a refusal is not repeated. */
function useReadRows(seenOf: ((rows: readonly NotificationItem[]) => readonly NotificationItem[]) | null): void {
  const rows = useBellRows();
  const { mutate } = useMarkNotificationsRead();
  const told = useRef(new Set<string>());
  useEffect(() => {
    if (!seenOf || !rows) return;
    for (const row of seenOf(rows)) {
      const key = newsKey(row);
      if (told.current.has(key)) continue;
      told.current.add(key);
      mutate(row.id);
    }
  }, [mutate, rows, seenOf]);
}

/**
 * The bell's rows about a homework go out while that homework is open and in front (`looking`): also a result that comes while
 * the student looks at it — the figure at the bell would call him to what he has just read.
 */
export function useReadHomeworkNews(assignmentId: string, looking: boolean): void {
  useReadRows(useMemo(() => (looking ? (rows) => unreadOfHomework(rows, assignmentId) : null), [assignmentId, looking]));
}

/**
 * … and so do «Тебя пустили на занятие …» and «Назначено занятие …» while the student is at that lesson: the header of «Занятие»
 * itself knows that it is in front (`looking`), and which lesson is on is in the cache. Only once he has entered it: while the tab asks which of two
 * lessons to open (102 · 4.14), the cache holds the server's pick, and he has seen nothing of it.
 */
export function useReadLessonNews(looking: boolean): void {
  const api = useApi();
  const lesson = useQuery({ ...liveLessonQuery(api), enabled: false });
  const active = looking ? lesson.data?.active : null;
  const startsAt = active?.joinedAt ? active.startsAt : undefined;
  useReadRows(useMemo(() => (startsAt === undefined ? null : (rows) => unreadOfLesson(rows, startsAt)), [startsAt]));
}

/** The student's schedule as the app has it and the moves it has seen, for the rows of the bell: this observer never fetches. */
export function useBellLessons(): BellLessons {
  const api = useApi();
  const schedule = useQuery({ queryKey: qk('studentStudy', 'getSchedule'), queryFn: ({ signal }) => api.studentStudy.getSchedule({ signal }), enabled: false });
  const moves = useLessonMoves();
  const now = useShellNow();
  return { lessons: schedule.data?.lessons, asOf: schedule.data && Date.parse(schedule.data.serverNow), moves, now };
}

/** The student's streak (`GET /student/streak`); disabled for the other roles, which never request it. */
export function useStudentStreak() {
  const api = useApi();
  const role = useRole();
  return useQuery({
    queryKey: qk('shell', 'getStreak'),
    queryFn: () => api.shell.getStreak(),
    enabled: role === 'STUDENT',
    select: (response) => response.streak,
  });
}

/**
 * The Moscow day a cached streak is read on (`streakForDay` from `@/domain/student-streak`). The streak
 * response has no `serverNow`, so the device clock is corrected with the deadlines response, the same
 * pairing the overview uses: the app-bar pill and the home widget always count the streak on one day.
 * This observer never fetches — the overview and the reminders own that read; it only follows the cache.
 */
export function useStreakToday(): string {
  return mskToday(useShellNow());
}

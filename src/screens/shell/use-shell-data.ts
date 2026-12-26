// Data the shell keeps for every signed-in user (00 §3.2 "Background calls"): the bell and, for a
// student, the streak. Both are refreshed by the realtime bridge; screens read them through these hooks.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';

import { qk, useApi } from '@/api';
import type { NotificationsResponse } from '@/api/types';
import { homeworkAssignmentLabel } from '@/domain/homework-label';
import { correctedNow } from '@/domain/server-clock';
import { mskToday } from '@/domain/moscow-time';
import { useI18n } from '@/i18n';
import { useRole, useSession } from '@/providers';
import { useNowTick } from '@/services/clock';

import { newHomeworkIds, newsKey, unreadOfHomework, type HomeworkName } from './notification-row';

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

/** The cached bell for a screen that only looks at it: this observer never fetches, the shell owns that read. */
function useCachedNotifications(): NotificationsResponse | undefined {
  const api = useApi();
  return useQuery({ queryKey: NOTIFICATIONS_KEY, queryFn: () => api.shell.listNotifications(), enabled: false }).data;
}

/** Homeworks with an unread «новое ДЗ» in the bell: the word «новое» of their rows. Asks nothing. */
export function useNewHomeworkIds(): ReadonlySet<string> {
  return newHomeworkIds(useCachedNotifications()?.notifications ?? []);
}

/** The names of the student's homeworks for the rows of the bell, from the deadlines the app has read. Asks nothing. */
export function useHomeworkNames(): ReadonlyMap<string, HomeworkName> {
  const api = useApi();
  const { locale } = useI18n();
  const deadlines = useQuery({
    queryKey: qk('studentStudy', 'getHomeworkDeadlines'),
    queryFn: () => api.studentStudy.getHomeworkDeadlines(),
    enabled: false,
  });
  return new Map((deadlines.data?.items ?? []).map((item) => [item.id, { label: homeworkAssignmentLabel(item, locale), named: Boolean(item.title?.trim()) }]));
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
    // did not deliver).
    onSettled: () => queryClient.invalidateQueries({ queryKey: NOTIFICATIONS_KEY }),
  });
}

/**
 * The bell's rows about a homework go out while that homework is open and in front (`looking`): also a result that comes while
 * the student looks at it — the figure at the bell would call him to what he has just read. Each piece of news is told to the
 * server once: a refusal is not repeated.
 */
export function useReadHomeworkNews(assignmentId: string, looking: boolean): void {
  const rows = useCachedNotifications()?.notifications;
  const { mutate } = useMarkNotificationsRead();
  const told = useRef(new Set<string>());
  useEffect(() => {
    if (!looking || !rows) return;
    for (const row of unreadOfHomework(rows, assignmentId)) {
      const key = newsKey(row);
      if (told.current.has(key)) continue;
      told.current.add(key);
      mutate(row.id);
    }
  }, [assignmentId, looking, mutate, rows]);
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
  const api = useApi();
  const deadlines = useQuery({
    queryKey: qk('studentStudy', 'getHomeworkDeadlines'),
    queryFn: () => api.studentStudy.getHomeworkDeadlines(),
    enabled: false,
  });
  const deviceNow = useNowTick(60_000);
  return mskToday(correctedNow(deadlines.data?.serverNow, deadlines.dataUpdatedAt, deviceNow));
}

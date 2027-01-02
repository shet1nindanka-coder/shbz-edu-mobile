import { useQuery } from '@tanstack/react-query';
import { useSegments } from 'expo-router';
import { useEffect, useMemo, useRef } from 'react';

import { qk, useApi, type UserRole } from '@/api';
import { formatInZone } from '@/domain/dates';
import { homeworkAssignmentLabel } from '@/domain/homework-label';
import { STUDENT_LIST_MAX } from '@/domain/student-list';
import { useI18n } from '@/i18n';
// By path, not from the barrel: `@/navigation` reads the session of this folder.
import { navigateTo } from '@/navigation/navigate';
import { linkAfterSignIn } from '@/navigation/pending-link';
import { sessionBottomRoute } from '@/navigation/root-stack';
import { liveLessonQuery } from '@/services/live-lesson';
import {
  localNotifications,
  planHomeworkReminders,
  planLessonReminders,
  planParentCallReminders,
  selectReminders,
  type ReminderTexts,
} from '@/services/notifications';
import type { ReminderCategory } from '@/services/preferences';
import { useRealtimeBridge } from '@/services/realtime';

import { HomeworkCheckFollower } from './homework-check-follower';
import { useKeepLessonMoves } from './lesson-moves';
import { useKeepLessonRecords } from './lesson-records';
import { NewcomerHints } from './newcomer-hints';
import { usePreferences } from './preferences-provider';
import { useOpenRole, useSession } from './session-provider';
import { useKeepUnsentPhotos } from './unsent-photos';

/** How often "now" is re-read for planning (a reminder whose time has passed drops out on the next tick). */
const REMINDER_REPLAN_MS = 15 * 60 * 1000;

/**
 * Everybody, in the largest portion: the list comes the most urgent first, and those whose call becomes due in
 * the coming days stand after the ones that are due already (95-sync-shell §2.7).
 */
const DUE_CALLS = { scope: 'all', show: STUDENT_LIST_MAX } as const;

/**
 * Background work of the shell while a user is signed in (00 §3.2 "Background calls"): the realtime
 * bridge, the local reminders, the check of a student's homework, his moved lessons, his unsent photos, the hints of a new one and what opens after a
 * sign-in. Renders nothing.
 */
export function ShellEffects() {
  const { user, landing } = useSession();
  // Nothing of his is read before the rules of the platform are accepted (100 §8.1).
  const role = useOpenRole();
  useRealtimeBridge(role, role === null ? null : (user?.id ?? null));
  if (role === null) return null;
  return (
    <>
      <ReminderSync />
      {role === 'STUDENT' ? <HomeworkCheckFollower /> : null}
      {role === 'STUDENT' ? <LessonMoveKeeper /> : null}
      {role === 'STUDENT' ? <LessonRecordKeeper /> : null}
      {role === 'STUDENT' ? <UnsentPhotosKeeper /> : null}
      {role === 'STUDENT' && user ? <NewcomerHints key={user.id} userId={user.id} /> : null}
      {landing ? <SignInLanding role={role} /> : null}
    </>
  );
}

/** Remembers from what time a lesson was moved, for as long as the student is signed in. */
function LessonMoveKeeper() {
  useKeepLessonMoves();
  return null;
}

/** Remembers what a lesson has said of his hand-ins, for when it is over. */
function LessonRecordKeeper() {
  useKeepLessonRecords();
  return null;
}

/** Shots that have reached the server after all, or whose homework or lesson is over, leave the device. */
function UnsentPhotosKeeper() {
  useKeepUnsentPhotos();
  return null;
}

/**
 * Opens what the person who has just signed in came for: the call whose link he followed, else the settings when his
 * password is easy to guess, else nothing (95-sync-shell §2.3). It waits for the role's home, so «back» leads there,
 * and runs once per sign-in: it is mounted by the sign-in and leaves with the session. The same after the rules of the platform were
 * accepted, also in a restored session (100 §8.1).
 */
function SignInLanding({ role }: { role: UserRole }) {
  const { passwordWeak } = useSession();
  const homeShown = (useSegments() as string[])[0] === sessionBottomRoute(role);
  const done = useRef(false);
  useEffect(() => {
    if (!homeShown || done.current) return;
    done.current = true;
    const link = linkAfterSignIn({ passwordWeak });
    if (link) navigateTo(link, role);
  }, [homeShown, passwordWeak, role]);
  return null;
}

/**
 * Keeps the device's scheduled reminders equal to what the data says. It reads the same queries the
 * screens use (same keys), so a refetch caused by a realtime event or a mutation re-plans the reminders
 * with no extra wiring.
 */
function ReminderSync() {
  const api = useApi();
  const { user } = useSession();
  const { preferences } = usePreferences();
  const { locale, dict, m, zone } = useI18n();
  const role = user?.role ?? null;
  const supported = localNotifications.supported;
  const { reminders } = preferences;

  const wantHomework = supported && role === 'STUDENT' && reminders.homeworkDeadlines;
  const wantLesson = supported && role === 'STUDENT' && reminders.lessonStart;
  // Parent-call reminders reach the developer only (the site's rule since 27.11.2026).
  const wantCalls = supported && role === 'DEVELOPER' && reminders.parentCalls;

  const deadlines = useQuery({
    queryKey: qk('studentStudy', 'getHomeworkDeadlines'),
    queryFn: () => api.studentStudy.getHomeworkDeadlines(),
    enabled: wantHomework,
    refetchInterval: REMINDER_REPLAN_MS,
  });
  const lesson = useQuery({
    ...liveLessonQuery(api),
    enabled: wantLesson,
    refetchInterval: REMINDER_REPLAN_MS,
  });
  // The same read as the pages of the schedule: what the teacher moves or cancels re-plans the reminders by itself.
  const schedule = useQuery({
    queryKey: qk('studentStudy', 'getSchedule'),
    queryFn: ({ signal }) => api.studentStudy.getSchedule({ signal }),
    enabled: wantLesson,
    refetchInterval: REMINDER_REPLAN_MS,
  });
  const calls = useQuery({
    queryKey: qk('calls', 'getParentCallsOverview', DUE_CALLS),
    queryFn: () => api.calls.getParentCallsOverview(DUE_CALLS),
    enabled: wantCalls,
    refetchInterval: REMINDER_REPLAN_MS,
  });

  const texts = useMemo<ReminderTexts>(
    () => ({
      homeworkTitle: m.shell.reminders.homeworkTitle,
      homeworkBody: m.shell.reminders.homeworkBody,
      lessonSoonTitle: m.shell.reminders.lessonSoonTitle,
      lessonStartTitle: m.shell.reminders.lessonStartTitle,
      lessonSoonBody: m.common.reminders.lessonSoonBody,
      lessonBody: m.shell.reminders.lessonBody,
      parentCallTitleForms: dict.notifications.parentCall.summaryTitleForms,
      parentCallBody: dict.notifications.parentCall.summaryDue,
    }),
    [dict, m],
  );

  const channelName = m.shell.reminders.channelName;
  const deadlinesData = wantHomework ? deadlines.data : undefined;
  const lessonData = wantLesson ? lesson.data : undefined;
  const scheduleData = wantLesson ? schedule.data : undefined;
  const callsData = wantCalls ? calls.data : undefined;
  // `dataUpdatedAt` moves on every refetch, which also re-reads the clock below.
  const stamp = Math.max(deadlines.dataUpdatedAt, lesson.dataUpdatedAt, schedule.dataUpdatedAt, calls.dataUpdatedAt);

  useEffect(() => {
    if (!supported) return;
    let active = true;
    void (async () => {
      const permission = await localNotifications.getPermission();
      if (!active) return;
      if (permission.status !== 'granted' || !(wantHomework || wantLesson || wantCalls)) {
        await localNotifications.cancelAll();
        return;
      }
      const now = Date.now();
      const planned = [
        ...planHomeworkReminders(deadlinesData, now, texts, {
          // «ДЗ N» without the topic: the body names the topics of the homework itself.
          homeworkLabel: (homework) => homeworkAssignmentLabel({ title: homework.title, orderInTopic: homework.orderInTopic }, locale),
          dateTime: (iso) => formatInZone(iso, 'dayMonthTime', locale, zone) ?? '',
        }),
        ...planLessonReminders({ schedule: scheduleData, live: lessonData }, now, texts, {
          time: (at) => formatInZone(at, 'time', locale, zone) ?? '',
        }),
        ...planParentCallReminders(callsData, now, texts, locale),
      ];
      // A category that is wanted but whose query has not answered yet (cold start without a connection,
      // a failed first load) keeps what is already scheduled: "no data yet" is not "nothing to remind of".
      const unknown: ReminderCategory[] = [];
      if (wantHomework && deadlinesData === undefined) unknown.push('homeworkDeadlines');
      // The live lesson alone adds the next one; the others that are set already stay until the schedule says what has become of them.
      if (wantLesson && scheduleData === undefined) unknown.push('lessonStart');
      if (wantCalls && callsData === undefined) unknown.push('parentCalls');
      await localNotifications.ensureChannel(channelName);
      if (active) await localNotifications.sync(selectReminders(planned, reminders), unknown);
    })();
    return () => {
      active = false;
    };
  }, [supported, wantHomework, wantLesson, wantCalls, deadlinesData, lessonData, scheduleData, callsData, stamp, texts, channelName, reminders, locale, zone, dict]);

  return null;
}

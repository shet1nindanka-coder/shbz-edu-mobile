import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRef } from 'react';
import { View } from 'react-native';

import { failedActionText, qk, useApi } from '@/api';
import type { ScheduleLessonDto } from '@/api/types';
import { RetryWaitLine, type RetryWait } from '@/components/retry-wait';
import { factsOf, keepNames } from '@/domain/keep-together';
import { LESSON_CALL_MAX_STUDENTS } from '@/domain/lesson-call';
import { capitalized } from '@/domain/text';
import { toLocalDateTimeInput } from '@/domain/time-zone';
import { plural, useI18n } from '@/i18n';
import { untilReadAgain } from '@/services/query';
import { makeStyles } from '@/theme';
import { BottomSheet, Button, FactLine, Notice, Text } from '@/ui';

import { BusyNotice } from '../lessons/busy-notice';
import { useLessonWhen } from '../lessons/use-lesson-when';
import { invalidateAroundLesson } from '../shared/invalidate';
import { staffLessonMeta, staffRowAction } from './schedule-logic';

export type ScheduleLeadSheetProps = {
  visible: boolean;
  /** The lesson as the latest schedule has it; the owner keeps the last one while the sheet slides away. */
  lesson: ScheduleLessonDto | null;
  /** The latest schedule has it no more: there is nothing to take, only the answer to read. */
  gone: boolean;
  /** The server-corrected clock: «завтра, 18:30». */
  now: number;
  /** `api:open-lesson-lead`, shared with «Отказаться вести»: the owner keeps it, a reopened sheet is still locked. */
  wait: RetryWait;
  onClose: () => void;
  /** The lesson is his now: told once the sheet has left. */
  onTaken: (lesson: ScheduleLessonDto) => void;
};

/**
 * Somebody else's lesson in a teacher's schedule (99 §6.4): one thing can be done with it, so its sheet is no menu — when it is, who
 * leads it, how many have signed up, what he already has at that hour, and the one button «Вести занятие» / «Вести тоже». Over the button
 * stands what the press will do and whether it can be undone: before the start it can, a lesson that is on is taken for good, and he
 * learned that only afterwards, from its menu. The row and the button are two presses already, so no question follows. The answer comes
 * here: a refusal is told over the button, and the button goes when the re-read schedule says that the lesson can no longer be taken; a
 * taken one closes the sheet once the page under it shows the lesson as his own.
 */
export function ScheduleLeadSheet({ visible, lesson, gone, now, wait, onClose, onTaken }: ScheduleLeadSheetProps) {
  const styles = useStyles();
  const api = useApi();
  const queryClient = useQueryClient();
  const { dict, m, locale, zone } = useI18n();
  const t = dict.schedule.card;
  const whenOf = useLessonWhen(now);
  const taken = useRef<ScheduleLessonDto | null>(null);

  const lead = useMutation({
    mutationFn: (subject: ScheduleLessonDto) => api.planner.takeLessonLead(subject.id),
    onSuccess: async (_result, subject) => {
      taken.current = subject;
      invalidateAroundLesson(queryClient);
      // The spinner stays until the row has changed: the sheet left the old «Ведущий пока не назначен» standing, as if nothing was done.
      await untilReadAgain(() => queryClient.refetchQueries({ queryKey: qk('planner', 'getSchedule'), type: 'active' }, { cancelRefetch: false }));
      onClose();
    },
    onError: (error) => {
      wait.note(error);
      // `leadClosed`, `leadersFull`, `lessonNotFound`, `leadFailed`, no network — the state moved under the teacher: the
      // schedule is re-read to show what is really there.
      invalidateAroundLesson(queryClient);
    },
  });

  const action = lesson && !gone ? staffRowAction(lesson, 'TEACHER') : null;
  const offered = action === 'lead' || action === 'join';
  const begun = lesson !== null && Date.parse(lesson.startsAt) <= now;
  const facts = lesson ? staffLessonMeta(lesson, 'TEACHER', { ...t, leaderAssigned: m.planner.schedule.leaderAssigned, led: m.common.lesson }).full : '';
  const when = capitalized((lesson ? whenOf(lesson) : null) ?? '');

  return (
    <BottomSheet
      visible={visible}
      // Also on blur: a request on its way keeps the sheet, its answer has no other place.
      onClose={() => {
        if (!lead.isPending) onClose();
      }}
      onClosed={() => {
        const his = taken.current;
        taken.current = null;
        if (his) onTaken(his);
        // The next lesson opens without this one's refusal.
        lead.reset();
      }}
      closeLabel={m.common.actions.close}
      dismissible={!lead.isPending}
      // «Когда» is the line under it: an auto-title leaves out its own day and time there.
      title={lesson?.nameNearTime}
      footer={
        lesson && offered ? (
          <Button
            label={action === 'lead' ? t.lead : t.join}
            leftIcon={action === 'lead' ? 'userCheck' : 'userPlus'}
            fullWidth
            loading={lead.isPending}
            disabled={wait.waiting}
            onPress={() => lead.mutate(lesson)}
            testID="schedule-lead-submit"
          />
        ) : undefined
      }
      testID="schedule-lead-sheet"
    >
      {lesson ? (
        <View style={styles.body}>
          <View style={styles.facts}>
            <FactLine facts={factsOf(when)} variant="bodyStrong" color="textStrong" tabular accessibilityLabel={when} testID="schedule-lead-when" />
            {facts ? (
              <FactLine facts={factsOf(facts).map((fact) => keepNames(fact, lesson.otherTeacherNames))} tabular accessibilityLabel={facts} testID="schedule-lead-meta" />
            ) : null}
            {/* SPEC-GAP: 100 names it on a student's sheet and in «Открытое занятие» alone; the site says it in every row of the schedule, the staff's too. */}
            {lesson.callSeatsShort && lesson.status !== 'FINISHED' ? (
              <Text variant="small" color="textMuted" testID="schedule-lead-call-seats">
                {plural(locale, LESSON_CALL_MAX_STUDENTS, t.callSeatsForms)}
              </Text>
            ) : null}
          </View>
          {/* Two lessons at one time may be meant: he is told, nothing is forbidden, and no other time is offered — this one is not his to set. */}
          {action !== null ? (
            <BusyNotice startsAt={toLocalDateTimeInput(lesson.startsAt, zone)} durationMinutes={lesson.durationMinutes} exceptId={lesson.id} testID="schedule-lead-busy" />
          ) : null}
          {/* A consequence and no hint (98 O10). */}
          {!offered ? null : begun ? (
            <Notice tone="warning" text={m.planner.schedule.leadForGood} testID="schedule-lead-means" />
          ) : (
            <Text variant="small" color="textMuted" testID="schedule-lead-means">
              {m.planner.schedule.leadMeans}
            </Text>
          )}
          {lead.isError ? <Notice tone="error" text={failedActionText(lead.error, t.actionFailed)} testID="schedule-lead-error" /> : null}
          <RetryWaitLine wait={wait} testID="schedule-lead-wait" />
        </View>
      ) : null}
    </BottomSheet>
  );
}

const useStyles = makeStyles((t) => ({
  body: { gap: t.space.md },
  facts: { gap: t.space.xxs },
}));

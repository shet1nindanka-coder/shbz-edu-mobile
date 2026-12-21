import { useRef, useState } from 'react';
import { View } from 'react-native';

import type { ScheduleLessonDto } from '@/api/types';
import { formatInZone } from '@/domain/dates';
import { dayOffset } from '@/domain/schedule-view';
import { format, useI18n } from '@/i18n';
import { useScreenFocused } from '@/navigation';
import { makeStyles } from '@/theme';
import { Badge, BottomSheet, Button, Dialog, Notice, Text } from '@/ui';

import { isGreenBadge, lessonActions, lessonBadge, lessonEnd, lessonMeta, type ScheduleMutation } from './schedule-model';
import type { ScheduleActionState } from './use-schedule-action';

export type ScheduleLessonSheetProps = {
  /** The lesson shown, read from the latest schedule; null = closed. */
  lesson: ScheduleLessonDto | null;
  visible: boolean;
  now: number;
  action: ScheduleActionState;
  onClose: () => void;
  onClosed?: () => void;
  onEnterLesson: () => void;
  /** «Оставить запись»: the lesson's sheet comes back once the dialog has left. */
  onReopen: (lessonId: string) => void;
};

const BUSY: Record<ScheduleMutation, 'signingUp' | 'cancelling' | 'requestingJoin' | 'withdrawingRequest'> = {
  signUp: 'signingUp',
  cancel: 'cancelling',
  requestJoin: 'requestingJoin',
  withdrawRequest: 'withdrawingRequest',
};

/**
 * A lesson of the schedule unfolded: when, who leads it, the seats, the student's state and the one action
 * the site's row offers — «Записаться», «Отменить запись», «Попроситься», «Отозвать просьбу» — plus «Перейти
 * к занятию» while an own lesson is on. A failed request keeps the sheet open with the server's text; a done
 * one closes it (the schedule is re-read either way).
 *
 * «Отменить запись» frees a seat someone else may take, so it asks first (site `cancelConfirm*`, 93 §2.8):
 * the sheet slides away and the confirm dialog takes its place — one window at a time, as everywhere in the
 * app. The request runs only after «Отменить запись» in the dialog; a failure stays in the dialog.
 * «Оставить запись» (or dismissing the dialog) brings the sheet back after the dialog has left.
 */
// SPEC-GAP: 93-sync-student S3 keeps the sheet open under the dialog; two modals never overlap on iOS, so the sheet leaves and comes back on keep.
export function ScheduleLessonSheet({ lesson, visible, now, action, onClose, onClosed, onEnterLesson, onReopen }: ScheduleLessonSheetProps) {
  const styles = useStyles();
  const { dict, m, locale, zone } = useI18n();
  const t = dict.schedule.card;
  const next = dict.schedule.nextUp;

  const busy = action.pending !== null;
  const pendingHere = lesson !== null && action.pending?.lessonId === lesson.id;
  // The lesson whose sign-up is being cancelled: kept by value, the sheet forgets its lesson once closed.
  const [confirm, setConfirm] = useState<{ id: string; title: string } | null>(null);
  const [confirmVisible, setConfirmVisible] = useState(false);
  const confirmAfterClose = useRef(false);
  // Set by «Оставить запись» / a dismiss, read once the dialog has left: the success path never sets it.
  const reopenAfterClose = useRef(false);
  // A blur-close must not bring the sheet back above another screen.
  const focused = useScreenFocused();
  const confirmPending = confirm !== null && action.pending?.lessonId === confirm.id;
  const confirmError = confirm ? action.errors[confirm.id] : undefined;

  const body = (() => {
    if (!lesson) return null;
    const start = new Date(lesson.startsAt);
    const range = `${formatInZone(start, 'time', locale, zone) ?? ''}–${formatInZone(lessonEnd(lesson), 'time', locale, zone) ?? ''}`;
    const offset = dayOffset(start, new Date(now), zone);
    const when =
      offset === 0
        ? format(next.whenToday, { time: range })
        : offset === 1
          ? format(next.whenTomorrow, { time: range })
          : format(next.whenDate, { date: formatInZone(start, 'weekdayDayMonth', locale, zone) ?? '', time: range });
    const meta = lessonMeta(lesson, t);
    const badge = lessonBadge(lesson);
    const error = action.errors[lesson.id];
    return (
      <View style={styles.body}>
        <Text variant="bodyStrong" testID="schedule-sheet-when">
          {when}
          <Text variant="body" color="textMuted">{` · ${format(t.duration, { n: lesson.durationMinutes })}`}</Text>
        </Text>
        {meta ? (
          <Text variant="small" color="textMuted" testID="schedule-sheet-meta">
            {meta}
          </Text>
        ) : null}
        {badge ? (
          <View style={styles.badge}>
            <Badge label={t[badge]} tone={isGreenBadge(badge, lesson) ? 'GREEN' : 'none'} />
          </View>
        ) : null}
        {error ? <Notice tone="error" text={error} testID="schedule-sheet-error" /> : null}
      </View>
    );
  })();

  const footer = (() => {
    if (!lesson) return null;
    const { mutation, goToLesson } = lessonActions(lesson);
    if (!mutation && !goToLesson) return null;
    const run = (kind: ScheduleMutation) => async () => {
      if (await action.run(lesson.id, kind)) onClose();
    };
    const askCancel = () => {
      setConfirm({ id: lesson.id, title: lesson.title });
      confirmAfterClose.current = true;
      onClose();
    };
    const label = (kind: ScheduleMutation, idle: string) => (pendingHere && action.pending?.action === kind ? t[BUSY[kind]] : idle);
    return (
      <View style={styles.footer}>
        {goToLesson ? <Button label={t.goToLesson} rightIcon="forward" fullWidth onPress={onEnterLesson} disabled={busy} testID="schedule-sheet-enter" /> : null}
        {mutation === 'signUp' ? (
          <Button label={label('signUp', t.signUp)} leftIcon="calendarPlus" fullWidth loading={pendingHere} disabled={busy} onPress={run('signUp')} testID="schedule-sheet-signup" />
        ) : mutation === 'requestJoin' ? (
          <Button label={label('requestJoin', t.requestJoin)} leftIcon="userPlus" fullWidth loading={pendingHere} disabled={busy} onPress={run('requestJoin')} testID="schedule-sheet-request" />
        ) : mutation === 'cancel' ? (
          <Button label={t.cancel} leftIcon="close" variant="outline" fullWidth disabled={busy} onPress={askCancel} testID="schedule-sheet-cancel" />
        ) : mutation === 'withdrawRequest' ? (
          <Button
            label={label('withdrawRequest', t.withdrawRequest)}
            leftIcon="close"
            variant="outline"
            fullWidth
            loading={pendingHere}
            disabled={busy}
            onPress={run('withdrawRequest')}
            testID="schedule-sheet-withdraw"
          />
        ) : null}
      </View>
    );
  })();

  return (
    <>
      <BottomSheet
        visible={visible && lesson !== null}
        onClose={onClose}
        onClosed={() => {
          if (confirmAfterClose.current) {
            confirmAfterClose.current = false;
            setConfirmVisible(true);
          }
          onClosed?.();
        }}
        closeLabel={m.common.actions.close}
        title={lesson?.title}
        dismissible={!pendingHere}
        footer={footer}
        testID="schedule-lesson-sheet"
      >
        {body}
      </BottomSheet>
      <Dialog
        visible={confirmVisible}
        title={t.cancelConfirmTitle}
        description={confirm ? format(t.cancelConfirmText, { title: confirm.title }) : undefined}
        confirmLabel={t.cancel}
        pendingLabel={t.cancelling}
        cancelLabel={t.cancelConfirmKeep}
        pending={confirmPending}
        onConfirm={async () => {
          if (confirm && (await action.run(confirm.id, 'cancel'))) setConfirmVisible(false);
        }}
        onCancel={() => {
          reopenAfterClose.current = true;
          setConfirmVisible(false);
        }}
        onClosed={() => {
          const reopen = reopenAfterClose.current;
          reopenAfterClose.current = false;
          if (reopen && confirm && focused) onReopen(confirm.id);
        }}
        testID="schedule-cancel-dialog"
      >
        {confirmError ? <Notice tone="error" text={confirmError} testID="schedule-cancel-error" /> : null}
      </Dialog>
    </>
  );
}

const useStyles = makeStyles((t) => ({
  body: { gap: t.space.xs },
  badge: { flexDirection: 'row' },
  footer: { gap: t.space.xs },
}));

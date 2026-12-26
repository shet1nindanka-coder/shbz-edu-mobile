import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';

import type { ScheduleLessonDto } from '@/api/types';
import { formatInZone } from '@/domain/dates';
import { keepTimes } from '@/domain/keep-together';
import { lessonOpensAt } from '@/domain/lesson-status';
import { lessonPhase } from '@/domain/schedule-view';
import { format, useI18n } from '@/i18n';
import { useScreenFocused } from '@/navigation';
import { makeStyles } from '@/theme';
import { Badge, BottomSheet, Button, Dialog, FactLine, Notice, Text, accessibilityLabelOf, useEventAnnouncement } from '@/ui';

import {
  boardPdfNote,
  cancelBlockedReason,
  clashLine,
  clashingLessons,
  isGreenBadge,
  lessonActions,
  lessonBadge,
  lessonMeta,
  lessonRange,
  lessonWhen,
  oneToOne,
  topicsLine,
  type ScheduleMutation,
} from './schedule-model';
import type { ScheduleActionState } from './use-schedule-action';

export type ScheduleLessonSheetProps = {
  /** The lesson shown, read from the latest schedule; one that has left it stays here while the window slides away. */
  lesson: ScheduleLessonDto | null;
  /** The whole schedule: another own lesson at the same time is named. */
  lessons: readonly ScheduleLessonDto[];
  visible: boolean;
  now: number;
  action: ScheduleActionState;
  /** The sheet lies over the tab «Занятие»: the way in is this page. */
  inLessonTab?: boolean;
  onClose: () => void;
  onEnterLesson: () => void;
  /** «PDF доски» of a past lesson: closes the sheet and opens the document's screen. */
  onOpenBoardPdf: (lessonId: string) => void;
  /** «Оставить запись»: the lesson's sheet comes back once the dialog has left. */
  onReopen: (lessonId: string) => void;
};

/**
 * For so long a button that has come in the place of another one takes no press: «Отозвать просьбу» stands exactly under the finger
 * that has pressed «Попроситься», and the second tap of a hurried one took the request back.
 */
const SETTLE_MS = 800;

/** Words of a running action; the quiet ones (cancel, withdraw) keep their label under the button's own spinner. */
const BUSY = { signUp: 'signingUp', requestJoin: 'requestingJoin' } as const;

/**
 * A lesson of the schedule unfolded: when, who leads it, the seats, its topics, the student's state and the one action
 * the site's row offers — «Записаться», «Отменить запись», «Попроситься на занятие», «Отозвать просьбу» — plus «Перейти
 * к занятию» while an own lesson can be entered. An own lesson that is ahead says where and from when one goes in. Another
 * lesson of his at the same time, or one he waits to be let into, is named over the button: nothing is forbidden. A failed request
 * keeps the sheet open with the server's text; so does one that was accepted — a sign-up, a request, a request taken back — with
 * the new state in it, or the press would have no answer (a cancelled sign-up has had its dialog, and closes the sheet). A past
 * lesson of the student's own offers «PDF доски» for the week the document is kept (95-sync-student §2.6), or says why there is
 * none.
 *
 * The rare action — cancel, withdraw — is the quiet button under the main one: a student can do one thing with a lesson, and
 * a menu of one row is not made (96 R21, 99 §6). «Отменить запись» stands at every own lesson that is not over; where it
 * cannot be cancelled it is grey and one line under it says why (99 §7.3).
 *
 * «Отменить запись» frees a seat someone else may take, so it asks first (site `cancelConfirm*`, 93 §2.8):
 * the sheet slides away and the confirm dialog takes its place — one window at a time, as everywhere in the
 * app. The request runs only after «Отменить запись» in the dialog; a failure stays in the dialog.
 * «Оставить запись» (or dismissing the dialog) brings the sheet back after the dialog has left.
 */
// SPEC-GAP: 93-sync-student S3 keeps the sheet open under the dialog; two modals never overlap on iOS, so the sheet leaves and comes back on keep.
export function ScheduleLessonSheet({ lesson, lessons, visible, now, action, inLessonTab = false, onClose, onEnterLesson, onOpenBoardPdf, onReopen }: ScheduleLessonSheetProps) {
  const styles = useStyles();
  const { dict, m, locale, zone } = useI18n();
  const t = dict.schedule.card;
  const next = dict.schedule.nextUp;
  const copy = m.student.schedule;
  const announce = useEventAnnouncement();

  const busy = action.pending !== null;
  const pendingHere = lesson !== null && action.pending?.lessonId === lesson.id;
  // The lesson whose sign-up is being cancelled: kept by value, the sheet has left by then.
  const [confirm, setConfirm] = useState<{ id: string; title: string } | null>(null);
  const [confirmVisible, setConfirmVisible] = useState(false);
  const confirmAfterClose = useRef(false);
  // Set by «Оставить запись» / a dismiss, read once the dialog has left: the success path never sets it.
  const reopenAfterClose = useRef(false);
  // A blur-close must not bring the sheet back above another screen.
  const focused = useScreenFocused();
  const confirmPending = confirm !== null && action.pending?.lessonId === confirm.id;
  const confirmError = confirm ? action.errors[confirm.id] : undefined;
  // The lesson whose request has just been taken back, until the window is closed.
  const [withdrawnId, setWithdrawnId] = useState<string | null>(null);

  const offers = lesson ? { ...lessonActions(lesson, now), blocked: cancelBlockedReason(lesson) } : null;
  const isSettling = useSettling(lesson?.id ?? null, offers ? `${offers.goToLesson} ${offers.mutation ?? ''} ${offers.blocked ?? ''}` : '');
  // The promise of a request goes on to the button: it takes no second press until that is over.
  const settled = (press: () => unknown) => (isSettling() ? undefined : press());

  const footer = (() => {
    if (!lesson || !offers) return null;
    const { mutation, goToLesson, blocked } = offers;
    const { boardPdfUntil } = lesson;
    if (!mutation && !blocked && !goToLesson && !boardPdfUntil) return null;
    const run = (kind: Exclude<ScheduleMutation, 'cancel'>) => async () => {
      if (!(await action.run(lesson.id, kind))) return;
      // The sheet now shows what has come of it.
      setWithdrawnId(kind === 'withdrawRequest' ? lesson.id : null);
      announce(kind === 'signUp' ? t.enrolledBadge : kind === 'requestJoin' ? t.requestedBadge : copy.withdrawn);
    };
    const askCancel = () => {
      setConfirm({ id: lesson.id, title: lesson.title });
      confirmAfterClose.current = true;
      onClose();
    };
    const label = (kind: keyof typeof BUSY, idle: string) => (pendingHere && action.pending?.action === kind ? t[BUSY[kind]] : idle);
    return (
      <View style={styles.footer}>
        {goToLesson ? <Button label={t.goToLesson} rightIcon="forward" fullWidth onPress={() => settled(onEnterLesson)} disabled={busy} testID="schedule-sheet-enter" /> : null}
        {mutation === 'signUp' ? (
          <Button label={label('signUp', t.signUp)} leftIcon="calendarPlus" fullWidth loading={pendingHere} disabled={busy} onPress={() => settled(run('signUp'))} testID="schedule-sheet-signup" />
        ) : mutation === 'requestJoin' ? (
          <>
            {/* A consequence, not a hint: the press does not let him in by itself. Or the answer to «Отозвать просьбу». */}
            <Text variant="caption" color="textMuted" align="center" testID="schedule-sheet-request-note">
              {withdrawnId === lesson.id ? copy.withdrawn : copy.requestDecides}
            </Text>
            <Button
              label={label('requestJoin', copy.requestJoin)}
              leftIcon="userPlus"
              fullWidth
              loading={pendingHere}
              disabled={busy}
              onPress={() => settled(run('requestJoin'))}
              testID="schedule-sheet-request"
            />
          </>
        ) : mutation === 'cancel' ? (
          <Button label={t.cancel} leftIcon="close" variant="outline" fullWidth disabled={busy} onPress={() => settled(askCancel)} testID="schedule-sheet-cancel" />
        ) : mutation === 'withdrawRequest' ? (
          <Button
            label={t.withdrawRequest}
            leftIcon="close"
            variant="outline"
            fullWidth
            loading={pendingHere}
            disabled={busy}
            onPress={() => settled(run('withdrawRequest'))}
            testID="schedule-sheet-withdraw"
          />
        ) : blocked ? (
          <View style={styles.blocked}>
            <Button
              label={t.cancel}
              // The cause is said with the button, not after it.
              accessibilityLabel={accessibilityLabelOf([t.cancel, t[blocked]], '. ')}
              leftIcon="close"
              variant="outline"
              fullWidth
              disabled
              testID="schedule-sheet-cancel"
            />
            <Text
              variant="caption"
              color="textMuted"
              align="center"
              numberOfLines={1}
              importantForAccessibility="no"
              accessibilityElementsHidden
              testID="schedule-sheet-cancel-reason"
            >
              {t[blocked]}
            </Text>
          </View>
        ) : null}
        {boardPdfUntil ? (
          <Button
            label={dict.whiteboard.pdf}
            // «PDF доски хранится до 21 декабря»: said, not printed under the button.
            accessibilityLabel={format(dict.whiteboard.pdfUntil, { date: formatInZone(boardPdfUntil, 'dayMonth', locale, zone) ?? '' })}
            leftIcon="fileDown"
            variant="outline"
            fullWidth
            onPress={() => onOpenBoardPdf(lesson.id)}
            testID="schedule-sheet-board-pdf"
          />
        ) : null}
      </View>
    );
  })();

  const body = (() => {
    if (!lesson) return null;
    const topics = topicsLine(lesson, next);
    const entry =
      lesson.enrolled && lessonPhase(lesson, now) === 'upcoming'
        ? format(inLessonTab ? copy.entryHere : copy.entry, { time: formatInZone(lessonOpensAt(lesson.startsAt), 'time', locale, zone) ?? '' })
        : null;
    const pdfNote = boardPdfNote(lesson, now);
    // Another lesson at the same time matters while something can still be done about this one.
    const concerns = lesson.status !== 'FINISHED' && (lesson.enrolled || offers?.mutation != null);
    const [clash, ...more] = concerns ? clashingLessons(lesson, lessons) : [];
    const clashText = clash
      ? clashLine(format(clash.enrolled ? copy.busy : copy.busyAsked, { title: clash.nameNearTime, time: lessonRange(clash, locale, zone) }), clash.nameNearTime)
      : null;
    const badge = lessonBadge(lesson);
    const error = action.errors[lesson.id];
    return (
      <View style={styles.body}>
        <FactLine
          variant="bodyStrong"
          color="textStrong"
          facts={[
            lessonWhen(lesson, now, locale, zone, next),
            <Text key="duration" variant="body" color="textMuted">
              {format(t.duration, { n: lesson.durationMinutes })}
            </Text>,
          ]}
          testID="schedule-sheet-when"
        />
        <FactLine facts={[oneToOne(lesson, copy.individual), ...lessonMeta(lesson, t)]} testID="schedule-sheet-meta" />
        {topics ? (
          <Text variant="small" color="label" testID="schedule-sheet-topics">
            {topics}
          </Text>
        ) : null}
        {badge ? (
          <View style={styles.badge}>
            <Badge label={t[badge]} tone={isGreenBadge(badge, lesson) ? 'GREEN' : 'none'} />
          </View>
        ) : null}
        {entry ? (
          <Text variant="small" color="textMuted" testID="schedule-sheet-entry">
            {keepTimes(entry)}
          </Text>
        ) : null}
        {pdfNote ? (
          <Text variant="small" color="textMuted" testID="schedule-sheet-pdf-note">
            {{ later: t.boardPdfLater, empty: copy.pdfEmpty, expired: copy.pdfExpired }[pdfNote]}
          </Text>
        ) : null}
        {clashText ? (
          <Notice
            tone="warning"
            text={more.length > 0 ? format(copy.busyMore, { busy: clashText, n: more.length }) : clashText}
            testID="schedule-sheet-clash"
          />
        ) : null}
        {error ? <Notice tone="error" text={error} testID="schedule-sheet-error" /> : null}
      </View>
    );
  })();

  return (
    <>
      <BottomSheet
        visible={visible && lesson !== null}
        onClose={onClose}
        onClosed={() => {
          setWithdrawnId(null);
          if (confirmAfterClose.current) {
            confirmAfterClose.current = false;
            setConfirmVisible(true);
          }
        }}
        closeLabel={m.common.actions.close}
        // «Когда» is the line under it: an auto-title leaves out its own day and time there.
        title={lesson?.nameNearTime}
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
        cancelLabel={t.cancelConfirmKeep}
        pending={confirmPending}
        // The place is given up, nothing is deleted: he may sign up again.
        tone="neutral"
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

/** Whether the buttons of this lesson have just changed (`SETTLE_MS`); a timer, not the device clock, says that it is over. */
function useSettling(lessonId: string | null, buttons: string): () => boolean {
  const settling = useRef(false);
  const last = useRef({ lessonId, buttons });
  useEffect(() => {
    const before = last.current;
    last.current = { lessonId, buttons };
    // Another lesson is another window: its buttons have replaced nothing.
    if (before.lessonId !== lessonId || before.buttons === buttons) return;
    settling.current = true;
    const timer = setTimeout(() => {
      settling.current = false;
    }, SETTLE_MS);
    return () => {
      clearTimeout(timer);
      settling.current = false;
    };
  }, [lessonId, buttons]);
  return () => settling.current;
}

const useStyles = makeStyles((t) => ({
  body: { gap: t.space.xs },
  badge: { flexDirection: 'row' },
  footer: { gap: t.space.xs },
  blocked: { gap: t.space.xxs },
}));

import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';

import type { ScheduleLessonDto } from '@/api/types';
import { formatInZone } from '@/domain/dates';
import { keepDots, keepTimes, keepTogether } from '@/domain/keep-together';
import { formatLessonWhen } from '@/domain/lesson-when';
import { lessonPhase } from '@/domain/schedule-view';
import { studentLessonName } from '@/domain/student-lesson-name';
import { format, useI18n } from '@/i18n';
import { useScreenFocused } from '@/navigation';
import { useLessonMove } from '@/providers';
import { LESSON_LEAD_TIME_MS } from '@/services/notifications';
import { makeStyles } from '@/theme';
import { Badge, BottomSheet, Button, Dialog, FactLine, Notice, Text, accessibilityLabelOf, useEventAnnouncement } from '@/ui';

import { LessonReminder } from './lesson-reminder';
import {
  boardPdfNote,
  cancelBlockedReason,
  clashLine,
  clashingLessons,
  entryWhen,
  isGreenBadge,
  lessonActions,
  lessonBadge,
  lessonMeta,
  lessonRange,
  lessonWhen,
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
  /** The reminders are refused in the settings of the device: «Профиль» says so. */
  onOpenProfile: () => void;
  /** The question «Отменить запись?» has left, whatever the answer: the lesson's sheet comes back. */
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
 * к занятию» while an own lesson can be entered. An own lesson that is ahead says where and from when one goes in, and whether the
 * phone will remind of it; one the teacher has moved, where it stood. Another lesson of his at the same time, or one he waits to be
 * let into, is named over the button: nothing is forbidden.
 *
 * What the press will come to is said before it (test people, round 4; consequences, not hints: 98 O10): a sign-up can be cancelled
 * until the start, a full lesson gets its button back when a place becomes free, of two lessons at one hour «Занятие» opens the one
 * that began first. One line of it per state.
 *
 * Every accepted press answers in the sheet, with the new state in it: a sign-up, a request, a request taken back, a sign-up
 * cancelled — the sheet that simply went away was taken for a fault by seven people. A failed one keeps the sheet open with the
 * server's text. A past lesson of the student's own offers «PDF доски» for the week the document is kept (95-sync-student §2.6), or
 * says why there is none.
 *
 * The rare action — cancel, withdraw — is the quiet button under the main one: a student can do one thing with a lesson, and
 * a menu of one row is not made (96 R21, 99 §6). «Отменить запись» stands at every own lesson that is not over; where it
 * cannot be cancelled it is grey and one line under it says why (99 §7.3).
 *
 * «Отменить запись» frees a seat someone else may take, and the set the teacher has made for him goes with it, so it asks first (site
 * `cancelConfirm*`, 93 §2.8): the sheet slides away and the confirm dialog takes its place — one window at a time, as everywhere in
 * the app. The request runs only after «Отменить запись» in the dialog; a failure stays in the dialog. Cancelled or kept, the sheet
 * comes back after the dialog has left.
 */
// SPEC-GAP: 93-sync-student S3 keeps the sheet open under the dialog; two modals never overlap on iOS, so the sheet leaves and comes back after it.
export function ScheduleLessonSheet({
  lesson,
  lessons,
  visible,
  now,
  action,
  inLessonTab = false,
  onClose,
  onEnterLesson,
  onOpenBoardPdf,
  onOpenProfile,
  onReopen,
}: ScheduleLessonSheetProps) {
  const styles = useStyles();
  const { dict, m, locale, zone } = useI18n();
  const t = dict.schedule.card;
  const next = dict.schedule.nextUp;
  const copy = m.student.schedule;
  const announce = useEventAnnouncement();
  const moveOf = useLessonMove();

  const busy = action.pending !== null;
  const pendingHere = lesson !== null && action.pending?.lessonId === lesson.id;
  // The lesson whose sign-up is being cancelled: kept by value, the sheet has left by then.
  const [confirm, setConfirm] = useState<{ id: string; text: string } | null>(null);
  const [confirmVisible, setConfirmVisible] = useState(false);
  const confirmAfterClose = useRef(false);
  // A blur-close must not bring the sheet back above another screen.
  const focused = useScreenFocused();
  const confirmPending = confirm !== null && action.pending?.lessonId === confirm.id;
  const confirmError = confirm ? action.errors[confirm.id] : undefined;
  // What has just been taken back — a request, a sign-up — and of which lesson: said over the button until the window is closed.
  const [undone, setUndone] = useState<{ id: string; text: string } | null>(null);
  const answer = undone !== null && undone.id === lesson?.id ? undone.text : null;

  const offers = lesson ? { ...lessonActions(lesson, now), blocked: cancelBlockedReason(lesson) } : null;
  const isSettling = useSettling(visible ? (lesson?.id ?? null) : null, offers ? `${offers.goToLesson} ${offers.mutation ?? ''} ${offers.blocked ?? ''}` : '');
  // The promise of a request goes on to the button: it takes no second press until that is over.
  const settled = (press: () => unknown) => (isSettling() ? undefined : press());

  const footer = (() => {
    if (!lesson || !offers) return null;
    const { mutation, goToLesson, blocked } = offers;
    const { boardPdfUntil } = lesson;
    // Over the main button, or alone where there is none: the answer to the last press, else what this one will come to.
    const line =
      answer ??
      (mutation === 'signUp'
        ? copy.canCancel
        : mutation === 'requestJoin'
          ? copy.requestDecides
          : lesson.signup === 'full'
            ? format(copy.fullWait, { action: lesson.status === 'ACTIVE' ? copy.requestJoin : t.signUp })
            : null);
    if (!mutation && !blocked && !goToLesson && !boardPdfUntil && !line) return null;
    const run = (kind: Exclude<ScheduleMutation, 'cancel'>) => async () => {
      if (!(await action.run(lesson.id, kind))) return;
      // The sheet now shows what has come of it.
      setUndone(kind === 'withdrawRequest' ? { id: lesson.id, text: copy.withdrawn } : null);
      announce(kind === 'signUp' ? t.enrolledBadge : kind === 'requestJoin' ? t.requestedBadge : copy.withdrawn);
    };
    const askCancel = () => {
      setConfirm({
        id: lesson.id,
        text: [
          // Each in a line of its own: after the name the line broke inside «17:00–18:00», and that is what the question is about.
          keepTimes(keepDots(lesson.nameNearTime)),
          `${keepTogether(lessonWhen(lesson, now, locale, zone, next))}.`,
          // Without a limit there is a place for everybody.
          lesson.capacity === null ? null : copy.cancelSeat,
          // An open lesson has topics only from the set that was made for him.
          lesson.topicTitles.length > 0 ? copy.cancelNumbers : null,
        ]
          .filter(Boolean)
          .join('\n'),
      });
      confirmAfterClose.current = true;
      onClose();
    };
    const label = (kind: keyof typeof BUSY, idle: string) => (pendingHere && action.pending?.action === kind ? t[BUSY[kind]] : idle);
    return (
      <View style={styles.footer}>
        {line ? (
          <Text variant="caption" color="textMuted" align="center" testID="schedule-sheet-note">
            {line}
          </Text>
        ) : null}
        {goToLesson ? <Button label={t.goToLesson} rightIcon="forward" fullWidth onPress={() => settled(onEnterLesson)} disabled={busy} testID="schedule-sheet-enter" /> : null}
        {mutation === 'signUp' ? (
          <Button label={label('signUp', t.signUp)} leftIcon="calendarPlus" fullWidth loading={pendingHere} disabled={busy} onPress={() => settled(run('signUp'))} testID="schedule-sheet-signup" />
        ) : mutation === 'requestJoin' ? (
          <Button
            label={label('requestJoin', copy.requestJoin)}
            leftIcon="userPlus"
            fullWidth
            loading={pendingHere}
            disabled={busy}
            onPress={() => settled(run('requestJoin'))}
            testID="schedule-sheet-request"
          />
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
    const move = moveOf(lesson);
    const moved =
      move &&
      (move.from === null
        ? m.common.lessonMove.byTeacher
        : format(m.common.lessonMove.was, { when: formatLessonWhen(move.from, now, locale, dict.planner.common.days, zone) }));
    const ahead = lesson.enrolled && lessonPhase(lesson, now) === 'upcoming';
    const entryTexts = { today: copy.entryToday, tomorrow: copy.entryTomorrow, date: copy.entryDate };
    const entry = ahead ? format(inLessonTab ? copy.entryHere : copy.entry, { when: entryWhen(lesson.startsAt, now, locale, zone, entryTexts) }) : null;
    const reminds = ahead && new Date(lesson.startsAt).getTime() - now > LESSON_LEAD_TIME_MS;
    const pdfNote = boardPdfNote(lesson, now);
    // Another lesson at the same time matters while something can still be done about this one.
    const concerns = lesson.status !== 'FINISHED' && (lesson.enrolled || offers?.mutation != null);
    const [clash, ...more] = concerns ? clashingLessons(lesson, lessons) : [];
    const clashText = (() => {
      if (!clash) return null;
      const name = studentLessonName(clash, copy.individual);
      // After his own request «ты уже ждёшь ответа» stood beside «Ждём ответа учителя» and was read as said twice.
      const sentence = clash.enrolled ? copy.busy : lesson.signup === 'requested' ? copy.askedToo : copy.busyAsked;
      const one = clashLine(format(sentence, { title: name, time: lessonRange(clash, locale, zone) }), name);
      const all = more.length > 0 ? format(copy.busyMore, { busy: one, n: more.length }) : one;
      const before = offers?.mutation === 'signUp' || offers?.mutation === 'requestJoin';
      return before ? `${all}.\n${copy.busyOpens}` : all;
    })();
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
        {moved ? (
          <Text variant="small" color="label" testID="schedule-sheet-moved">
            {keepTimes(moved)}
          </Text>
        ) : null}
        <FactLine facts={lessonMeta(lesson, { ...t, seatsFree: copy.seatsFree, seatsFreeNone: copy.seatsFreeNone })} testID="schedule-sheet-meta" />
        {topics ? (
          <Text variant="small" color="label" testID="schedule-sheet-topics">
            {topics}
          </Text>
        ) : null}
        {badge ? (
          <View style={styles.badge}>
            {/* «Прошло» alone did not say that it was his. */}
            <Badge label={badge === 'statusFinished' && lesson.enrolled ? copy.pastOwn : t[badge]} tone={isGreenBadge(badge, lesson) ? 'GREEN' : 'none'} />
          </View>
        ) : null}
        {entry ? (
          <Text variant="small" color="textMuted" testID="schedule-sheet-entry">
            {keepTimes(entry)}
          </Text>
        ) : null}
        {reminds ? <LessonReminder onOpenProfile={onOpenProfile} /> : null}
        {pdfNote ? (
          <Text variant="small" color="textMuted" testID="schedule-sheet-pdf-note">
            {{ later: t.boardPdfLater, empty: copy.pdfEmpty, expired: copy.pdfExpired }[pdfNote]}
          </Text>
        ) : null}
        {clashText ? <Notice tone="warning" text={clashText} testID="schedule-sheet-clash" /> : null}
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
          setUndone(null);
          if (confirmAfterClose.current) {
            confirmAfterClose.current = false;
            setConfirmVisible(true);
          }
        }}
        closeLabel={m.common.actions.close}
        // «Когда» is the line under it: an auto-title leaves out its own day and time there.
        title={lesson ? studentLessonName(lesson, copy.individual) : undefined}
        dismissible={!pendingHere}
        footer={footer}
        testID="schedule-lesson-sheet"
      >
        {body}
      </BottomSheet>
      <Dialog
        visible={confirmVisible}
        title={t.cancelConfirmTitle}
        description={confirm?.text}
        confirmLabel={t.cancel}
        // The spinner took the end of «Отменить запись» on a small phone.
        pendingLabel={dict.students.review.cancelPending}
        cancelLabel={t.cancelConfirmKeep}
        pending={confirmPending}
        // The place is given up, nothing is deleted: he may sign up again.
        tone="neutral"
        onConfirm={async () => {
          if (!confirm || !(await action.run(confirm.id, 'cancel'))) return;
          setUndone({ id: confirm.id, text: copy.cancelled });
          announce(copy.cancelled);
          setConfirmVisible(false);
        }}
        onCancel={() => setConfirmVisible(false)}
        onClosed={() => {
          // A lesson that has left the schedule meanwhile opens nothing (`useLessonSheet`).
          if (confirm && focused) onReopen(confirm.id);
          else setUndone(null);
        }}
        testID="schedule-cancel-dialog"
      >
        {confirmError ? <Notice tone="error" text={confirmError} testID="schedule-cancel-error" /> : null}
      </Dialog>
    </>
  );
}

/**
 * Whether the buttons of this lesson have just changed (`SETTLE_MS`); a timer, not the device clock, says that it is over. `lessonId`
 * — null while the sheet is away: what has changed under the question «Отменить запись?» counts from the moment the sheet is back,
 * with «Записаться» where the finger has just pressed.
 */
function useSettling(lessonId: string | null, buttons: string): () => boolean {
  const settling = useRef(false);
  const last = useRef({ lessonId, buttons });
  useEffect(() => {
    if (lessonId === null) return;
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

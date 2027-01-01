import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';

import type { ScheduleLessonDto, TheoryLibraryResponse } from '@/api/types';
import { formatInZone } from '@/domain/dates';
import { keepDots, keepNames, keepTimes, keepTogether } from '@/domain/keep-together';
import { formatLessonWhen } from '@/domain/lesson-when';
import { dayOffset, lessonPhase } from '@/domain/schedule-view';
import { studentLessonName } from '@/domain/student-lesson-name';
import { capitalized } from '@/domain/text';
import { format, useI18n } from '@/i18n';
import { useScreenFocused } from '@/navigation';
import { useLessonMove } from '@/providers';
import { LESSON_LEAD_TIME_MS } from '@/services/notifications';
import { makeStyles, useTheme } from '@/theme';
import { Badge, BottomSheet, Button, Dialog, FactLine, Icon, ListRow, Notice, Skeleton, Text, accessibilityLabelOf, useEventAnnouncement } from '@/ui';

import { theoryOfLesson } from '../work/sync-model';
import { LessonReminder } from './lesson-reminder';
import {
  behindOther,
  boardOpenUntil,
  boardPdfNote,
  callSeatsLine,
  cancelBlockedReason,
  clashLine,
  clashingLessons,
  endedEarly,
  entryWhen,
  hidesFromTab,
  isActionDone,
  isGreenBadge,
  lessonActions,
  lessonBadge,
  lessonEnd,
  lessonMeta,
  lessonRange,
  lessonWhen,
  namedTopics,
  opensInTab,
  opensInsteadOf,
  placeOfOthers,
  teachersLine,
  titleBesideSame,
  topicsLine,
  type ScheduleMutation,
} from './schedule-model';
import { useLessonCardTexts } from './use-lesson-card-texts';
import type { ScheduleActionState } from './use-schedule-action';

export type ScheduleLessonSheetProps = {
  /** The lesson shown, read from the latest schedule; one that has left it stays here while the window slides away. */
  lesson: ScheduleLessonDto | null;
  /** The whole schedule: another own lesson at the same time is named. */
  lessons: readonly ScheduleLessonDto[];
  visible: boolean;
  now: number;
  /** When the server gave the schedule: of a board closed since then it knows nothing. */
  readAt?: number;
  /** He had asked to be let into it, and the teacher has not answered: «Занятие» says so for twenty minutes after its end. Null — that is being read. */
  unanswered?: boolean | null;
  action: ScheduleActionState;
  /** The sheet lies over the tab «Занятие»: the way in is this page. */
  inLessonTab?: boolean;
  /** The topics that have a theory file; undefined — not read. */
  library?: TheoryLibraryResponse['topics'];
  /** That is on its way: the topics keep the place of its rows, or the window grew under the finger (Тимур, round 8). */
  libraryReading?: boolean;
  onClose: () => void;
  onEnterLesson: () => void;
  /** The whiteboard of an own lesson that is over, while it is open: closes the sheet and opens it. */
  onOpenBoard: (lessonId: string) => void;
  /** «PDF доски» of a past lesson: closes the sheet and opens the document's screen. */
  onOpenBoardPdf: (lessonId: string) => void;
  /** The theory of a topic of a lesson that is ahead: the same with its file. */
  onOpenTheory: (topic: TheoryLibraryResponse['topics'][number]) => void;
  /** The reminders are refused in the settings of the device: «Профиль» says so. */
  onOpenProfile: () => void;
  /** The question «Отменить запись?» has left, whatever the answer, or a request has failed after its window was closed: the window comes back. */
  onReopen: (lessonId: string) => void;
};

/**
 * For so long a button that has come in the place of another one takes no press: «Отозвать просьбу» stands exactly under the finger
 * that has pressed «Попроситься», and the second tap of a hurried one took the request back. «Отменить запись» has no such pause: its
 * question is the guard, and the first press of five people was lost in it.
 */
const SETTLE_MS = 800;

/** Words of a running action; the quiet ones (cancel, withdraw) keep their label under the button's own spinner. */
const BUSY = { signUp: 'signingUp', requestJoin: 'requestingJoin' } as const;

/**
 * A lesson of the schedule unfolded: when, who leads it, the seats, its topics, the student's state and the one action
 * the site's row offers — «Записаться», «Отменить запись», «Попроситься на занятие», «Отозвать просьбу» — plus «Перейти
 * к занятию» while an own lesson can be entered. An own lesson that is ahead says where and from when one goes in, and whether the
 * phone will remind of it; one he is not in — that it takes place in the app, and in which tab: nobody had told a newcomer (Марк, round 8). One the teacher has moved says where it stood. Another lesson of his at the same time, or one he waits to be
 * let into, is named over the button: nothing is forbidden. Under its topics — the theory of each that has a file, as on «Занятие»: the only
 * thing to press in the window of a lesson the teacher had set was a grey «Отменить запись» (Вера). One of others that is over has the theory
 * of the topic its name says, word for word.
 *
 * What the press will come to is said before it (test people, round 4; consequences, not hints: 98 O10): a sign-up can be cancelled
 * until the start, a full lesson gets its button back when a place becomes free, of two lessons at one hour it says which one «Занятие»
 * will open and what becomes of the other (`opensInsteadOf`) — before a request, and as long as it waits. One line of it per state.
 *
 * Every accepted press answers in the sheet, with the new state in it: a sign-up, a request, a request taken back, a sign-up
 * cancelled — the sheet that simply went away was taken for a fault by seven people. A failed one says how things stand, «Запись не
 * отменена, ты в списке», and under it the server's reason, when it gave one; it goes with the next press, with the window, and when
 * the schedule shows that the request had gone through after all. The window can be closed while its request runs: what has worked is
 * in the row, what has not opens the window again. A past lesson of the student's own offers «PDF доски · до 31 декабря» for the week the
 * document is kept (95-sync-student §2.6), or says why there is none; until the board closes, an hour after the end, it opens the board itself,
 * «Доска · до 18:20». One of others says that he was not on its list — or, as «Занятие» does, that his request has got no answer. One that was
 * finished before its time has no end, and says that it ended earlier (`endedEarly`).
 *
 * The rare action — cancel, withdraw — is the quiet button under the main one: a student can do one thing with a lesson, and
 * a menu of one row is not made (96 R21, 99 §6). «Отменить запись» stands at every own lesson that is not over; where it
 * cannot be cancelled it is grey and one line under it says why (99 §7.3).
 *
 * «Отменить запись» frees a seat someone else may take, and the set the teacher has made for him goes with it, so it asks first (site
 * `cancelConfirm*`, 93 §2.8): the sheet slides away and the confirm dialog takes its place — one window at a time, as everywhere in
 * the app. The request runs only after «Отменить запись» in the dialog; a failure stays in the dialog, and «Не отменять» takes it away.
 * Cancelled or kept, the sheet comes back after the dialog has left.
 */
// SPEC-GAP: 93-sync-student S3 keeps the sheet open under the dialog; two modals never overlap on iOS, so the sheet leaves and comes back after it.
export function ScheduleLessonSheet({
  lesson,
  lessons,
  visible,
  now,
  readAt,
  unanswered = false,
  action,
  inLessonTab = false,
  library,
  libraryReading = false,
  onClose,
  onEnterLesson,
  onOpenBoard,
  onOpenBoardPdf,
  onOpenTheory,
  onOpenProfile,
  onReopen,
}: ScheduleLessonSheetProps) {
  const styles = useStyles();
  const theme = useTheme();
  const { dict, m, locale, zone } = useI18n();
  const t = useLessonCardTexts();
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
  // What has just been taken back — a request, a sign-up — and of which lesson: said over the button until the window is closed.
  const [undone, setUndone] = useState<{ id: string; text: string } | null>(null);
  const answer = undone !== null && undone.id === lesson?.id ? undone.text : null;

  const failure = lesson ? action.errors[lesson.id] : undefined;
  // The answer was lost, not the request: the schedule has it.
  const cameThrough = failure !== undefined && lesson !== null && isActionDone(failure.action, lesson);
  const error =
    failure === undefined || cameThrough ? null : (testID: string) => <Notice tone="error" title={copy.failed[failure.action]} text={failure.text ?? undefined} testID={testID} />;

  // What the student sees by the time a request has answered.
  const seen = useRef({ visible, focused, lessonId: lesson?.id ?? null });
  useEffect(() => {
    seen.current = { visible, focused, lessonId: lesson?.id ?? null };
  });
  const close = () => {
    if (lesson && !pendingHere) action.clear(lesson.id);
    onClose();
  };
  const finishCancel = (lessonId: string) => {
    action.clear(lessonId);
    setUndone({ id: lessonId, text: copy.cancelled });
    announce(copy.cancelled);
    setConfirmVisible(false);
  };
  // … and there is nothing to ask about any more.
  const cancelled = confirmVisible && !confirmPending && cameThrough && confirm?.id === lesson?.id;
  const onCancelled = useRef(finishCancel);
  useEffect(() => {
    onCancelled.current = finishCancel;
  });
  const confirmId = confirm?.id;
  useEffect(() => {
    if (cancelled && confirmId !== undefined) onCancelled.current(confirmId);
  }, [cancelled, confirmId]);

  const offers = lesson ? { ...lessonActions(lesson, now), blocked: cancelBlockedReason(lesson) } : null;
  const behind = lesson ? behindOther(lesson, lessons, now) : null;
  // «Сегодня в 16:05» of a lesson that was finished before its time; one that has begun before midnight has its day.
  const startedText = ({ startsAt }: ScheduleLessonDto) =>
    dayOffset(new Date(startsAt), new Date(now), zone) === 0
      ? format(copy.startedToday, { time: timeOf(startsAt) })
      : capitalized(formatLessonWhen(startsAt, now, locale, dict.planner.common.days, zone));
  const timeOf = (value: Date | string) => formatInZone(value, 'time', locale, zone) ?? '';
  const boardUntil = lesson && boardOpenUntil(lesson, now);
  const isSettling = useSettling(visible ? (lesson?.id ?? null) : null, offers ? `${offers.goToLesson} ${offers.mutation ?? ''} ${offers.blocked ?? ''}` : '');
  // The promise of a request goes on to the button: it takes no second press until that is over.
  const settled = (press: () => unknown) => (isSettling() ? undefined : press());

  const footer = (() => {
    if (!lesson || !offers) return null;
    const { mutation, blocked } = offers;
    const { boardPdfUntil } = lesson;
    // «Занятие» shows another lesson of his: the way in would lead to that one.
    const goToLesson = offers.goToLesson && behind === null;
    const opensAt = behind?.opensAt ? format(copy.opensAfter, { time: timeOf(behind.opensAt) }) : null;
    // Over the main button, or alone where there is none: the answer to the last press, else what this one will come to.
    const line =
      answer ??
      opensAt ??
      (mutation === 'signUp'
        ? copy.canCancel
        : mutation === 'requestJoin'
          ? copy.requestDecides
          : lesson.signup === 'full'
            ? format(copy.fullWait, { action: lesson.status === 'ACTIVE' ? copy.requestJoin : t.signUp })
            : null);
    if (!mutation && !blocked && !goToLesson && !boardUntil && !boardPdfUntil && !line) return null;
    const run = (kind: Exclude<ScheduleMutation, 'cancel'>) => async () => {
      // «Запись отменена» over «Записываем…» was the answer to another press.
      setUndone(null);
      const done = await action.run(lesson.id, kind);
      const { visible: open, focused: here, lessonId } = seen.current;
      if (!done) {
        if (open ? lessonId !== lesson.id : !here) announce(copy.failed[kind]);
        // He had closed it, and nothing else on the page says that it has not worked. Not over another lesson's window.
        else if (!open) onReopen(lesson.id);
        return;
      }
      // The sheet now shows what has come of it.
      if (kind === 'withdrawRequest' && open) setUndone({ id: lesson.id, text: copy.withdrawn });
      announce(kind === 'signUp' ? t.enrolledBadge : kind === 'requestJoin' ? t.requestedBadge : copy.withdrawn);
    };
    const askCancel = () => {
      const leaders = teachersLine(lesson, { ...t, noTeacher: '' });
      setConfirm({
        id: lesson.id,
        text: [
          // Each in a line of its own: after the name the line broke inside «17:00–18:00», and that is what the question is about.
          keepTimes(keepDots(lesson.nameNearTime)),
          `${keepTogether(lessonWhen(lesson, now, locale, zone, next))}.`,
          // Of two «Математика» at one hour the name and the time are the same (Вера, round 9).
          leaders && `${keepNames(leaders, lesson.teacherNames)}.`,
          // Without a limit there is a place for everybody.
          lesson.capacity === null ? null : copy.cancelSeat,
          // An open lesson has topics only from the set that was made for him.
          lesson.topicTitles.length > 0 ? copy.cancelNumbers : null,
        ]
          .filter(Boolean)
          .join('\n'),
      });
      confirmAfterClose.current = true;
      close();
    };
    const label = (kind: keyof typeof BUSY, idle: string) => (pendingHere && action.pending?.action === kind ? t[BUSY[kind]] : idle);
    return (
      <View style={styles.footer}>
        {line ? (
          <Text variant="caption" color="textMuted" align="center" testID="schedule-sheet-note">
            {line}
          </Text>
        ) : null}
        {goToLesson ? <Button label={t.goToLesson} rightIcon="forward" fullWidth onPress={onEnterLesson} disabled={busy} testID="schedule-sheet-enter" /> : null}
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
          <Button label={t.cancel} leftIcon="close" variant="outline" fullWidth disabled={busy} onPress={askCancel} testID="schedule-sheet-cancel" />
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
        {boardUntil ? (
          <Button
            label={format(copy.boardButton, { time: timeOf(boardUntil) })}
            leftIcon="pen"
            variant="outline"
            fullWidth
            onPress={() => onOpenBoard(lesson.id)}
            testID="schedule-sheet-board"
          />
        ) : null}
        {boardPdfUntil ? (
          <Button
            // Until when it is kept: she would have come for it in January (Полина).
            label={format(copy.pdfButton, { date: formatInZone(boardPdfUntil, 'dayMonth', locale, zone) ?? '' })}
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
    const isAhead = lesson.enrolled && lesson.status !== 'FINISHED';
    // Of a lesson of others that is over there was nothing to read: a topic its very name has is the one thing known of it (Вера, round 9).
    const theoryTopics = isAhead ? lesson.topicTitles : namedTopics(lesson);
    const theory = theoryOfLesson(theoryTopics, library ?? []);
    const theoryReading = libraryReading && theoryTopics.length > 0;
    // Each of them is named in a row of its own then.
    const topics = theoryReading || lesson.topicTitles.every((title) => theory.some((topic) => topic.title === title)) ? null : topicsLine(lesson, next);
    const move = moveOf(lesson);
    const moved =
      move &&
      (move.from === null
        ? m.common.lessonMove.byTeacher
        : format(m.common.lessonMove.was, { when: formatLessonWhen(move.from, now, locale, dict.planner.common.days, zone) }));
    const ahead = lesson.enrolled && lessonPhase(lesson, now) === 'upcoming';
    const reminds = ahead && new Date(lesson.startsAt).getTime() - now > LESSON_LEAD_TIME_MS;
    const pdfNote = boardPdfNote(lesson, now, readAt);
    // Another lesson at the same time matters while something can still be done about this one.
    const concerns = lesson.status !== 'FINISHED' && (lesson.enrolled || offers?.mutation != null);
    const clashing = concerns ? clashingLessons(lesson, lessons) : [];
    const [clash, ...more] = clashing;
    const clashText = (() => {
      if (!clash) return null;
      const name = studentLessonName(clash, copy.individual);
      // After his own request «ты уже ждёшь ответа» stood beside «Ждём ответа учителя» and was read as said twice.
      const sentence = clash.enrolled ? copy.busy : lesson.signup === 'requested' ? copy.askedToo : copy.busyAsked;
      // With the same name as the title of this very window it is told apart by who leads it.
      const title = titleBesideSame(name, studentLessonName(lesson, copy.individual), clash.teacherNames);
      const one = clashLine(format(sentence, { title, time: lessonRange(clash, locale, zone) }), name);
      const all = more.length > 0 ? format(copy.busyMore, { busy: one, n: more.length }) : one;
      const asks = offers?.mutation === 'requestJoin' || lesson.signup === 'requested';
      // Two of his own at one hour: said where this one never comes up in «Занятие».
      const hidden = hidesFromTab(lesson, clashing);
      const opens = hidden
        ? ({ key: 'notYours', startsAt: hidden.startsAt, endsAt: lessonEnd(hidden), ownStartsAt: lesson.startsAt } as const)
        : asks || offers?.mutation === 'signUp'
          ? opensInsteadOf(lesson, clashing, now)
          : null;
      if (!opens) return all;
      const said = format(copy.opens[opens.key], { place: inLessonTab ? copy.opensHere : copy.opensTab, time: timeOf(opens.startsAt), end: timeOf(opens.endsAt), own: timeOf(opens.ownStartsAt) });
      const onlyIf = asks && (opens.key === 'thenYours' || opens.key === 'notYours' || opens.key === 'overYours');
      return `${all}.\n${keepTimes(onlyIf ? format(copy.opensIfLetIn, { text: said.charAt(0).toLocaleLowerCase() + said.slice(1) }) : capitalized(said))}`;
    })();
    // Where it takes place, one line under its state. Beside another lesson of his at that hour the warning says it.
    const entryTexts = { today: copy.entryToday, tomorrow: copy.entryTomorrow, date: copy.entryDate };
    const place = clashText ? null : placeOfOthers(lesson);
    const entry =
      ahead && !hidesFromTab(lesson, clashing)
        ? format(inLessonTab ? copy.entryHere : copy.entry, { when: entryWhen(lesson.startsAt, now, locale, zone, entryTexts, opensInTab(lesson, lessons)) })
        : place && { place: copy.place, ifLetIn: inLessonTab ? copy.ifLetInHere : copy.ifLetIn }[place];
    const callSeats = callSeatsLine(lesson, locale, t.callSeatsForms);
    const badge = lessonBadge(lesson);
    const isEarly = endedEarly(lesson, now);
    const overForOthers = unanswered === null ? t.statusFinished : unanswered ? copy.pastAsked : isEarly ? copy.pastOtherEarly : copy.pastOther;
    const over = lesson.enrolled ? (isEarly ? copy.pastOwnEarly : copy.pastOwn) : overForOthers;
    const badgeText = badge && (badge === 'statusFinished' ? over : badge === 'statusActive' && !lesson.enrolled ? copy.activeOther : t[badge]);
    // Its hour of the end is still ahead, and it was not true of it.
    const when = isEarly ? startedText(lesson) : lessonWhen(lesson, now, locale, zone, next);
    return (
      <View style={styles.body}>
        {/* Both hours are in it; how many minutes that is, is only spoken. */}
        <Text
          variant="bodyStrong"
          color="textStrong"
          accessibilityLabel={accessibilityLabelOf([when, isEarly ? null : format(t.duration, { n: lesson.durationMinutes })])}
          testID="schedule-sheet-when"
        >
          {keepTimes(when)}
        </Text>
        {moved ? (
          <Text variant="small" color="label" testID="schedule-sheet-moved">
            {keepTimes(moved)}
          </Text>
        ) : null}
        <FactLine facts={lessonMeta(lesson, t)} testID="schedule-sheet-meta" />
        {/* A consequence, not a hint: who comes later will find no place in the call. */}
        {callSeats ? (
          <Text variant="small" color="textMuted" testID="schedule-sheet-call-seats">
            {callSeats}
          </Text>
        ) : null}
        {topics ? (
          <Text variant="small" color="label" testID="schedule-sheet-topics">
            {topics}
          </Text>
        ) : null}
        {badge && badgeText ? (
          <View style={styles.badge}>
            {/* «Прошло» alone did not say whose it was: led by her teacher, a lesson of others looked like one she had missed (Вера); «Идёт
                сейчас» of the same name and the same teacher as his own — like his (Тимур). */}
            <Badge label={badgeText} tone={isGreenBadge(badge, lesson) ? 'GREEN' : 'none'} />
          </View>
        ) : null}
        {entry ? (
          <Text variant="small" color="textMuted" testID="schedule-sheet-entry">
            {keepTimes(entry)}
          </Text>
        ) : null}
        {theoryReading
          ? theoryTopics.map((title, index) => (
              <View key={title} style={styles.theoryReading} testID="schedule-sheet-theory-reading">
                <Skeleton width="55%" index={index} />
              </View>
            ))
          : null}
        {theory.map((topic) => (
          <ListRow
            key={topic.id}
            inset={0}
            left={<Icon name="bookOpen" size={theme.sizes.icon.md} color="textMuted" />}
            title={format(dict.student.homework.theoryForTopic, { topic: topic.title })}
            titleLines={2}
            chevron
            divider={false}
            onPress={() => onOpenTheory(topic)}
            testID={`schedule-sheet-theory-${topic.id}`}
          />
        ))}
        {reminds ? <LessonReminder onOpenProfile={onOpenProfile} /> : null}
        {pdfNote ? (
          <Text variant="small" color="textMuted" testID="schedule-sheet-pdf-note">
            {{ later: keepTimes(format(copy.pdfLater, { time: boardUntil ? timeOf(boardUntil) : '' })), empty: copy.pdfEmpty, expired: copy.pdfExpired }[pdfNote]}
          </Text>
        ) : null}
        {clashText ? <Notice tone="warning" text={clashText} testID="schedule-sheet-clash" /> : null}
        {error?.('schedule-sheet-error')}
      </View>
    );
  })();

  return (
    <>
      <BottomSheet
        visible={visible && lesson !== null}
        onClose={close}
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
        footer={footer}
        testID="schedule-lesson-sheet"
      >
        {body}
      </BottomSheet>
      <Dialog
        visible={confirmVisible}
        title={t.cancelConfirmTitle}
        description={confirm?.text}
        confirmLabel={copy.cancelConfirm}
        // The spinner took the end of «Отменить запись» on a small phone.
        pendingLabel={copy.cancelPending}
        cancelLabel={t.cancelConfirmKeep}
        pending={confirmPending}
        // The place is given up, nothing is deleted: he may sign up again.
        tone="neutral"
        onConfirm={async () => {
          if (confirm && (await action.run(confirm.id, 'cancel'))) finishCancel(confirm.id);
        }}
        onCancel={() => {
          if (confirm) action.clear(confirm.id);
          setConfirmVisible(false);
        }}
        onClosed={() => {
          // A lesson that has left the schedule meanwhile opens nothing (`useLessonSheet`).
          if (confirm && focused) onReopen(confirm.id);
          else setUndone(null);
        }}
        testID="schedule-cancel-dialog"
      >
        {error?.('schedule-cancel-error')}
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
  // As high as a row of one line.
  theoryReading: { minHeight: t.sizes.row, justifyContent: 'center' },
}));

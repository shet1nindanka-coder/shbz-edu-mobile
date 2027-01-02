import { useQuery } from '@tanstack/react-query';
import { View } from 'react-native';

import { qk, useApi } from '@/api';
import type { GetLessonResponse, ScheduleLessonDto, TheoryLibraryResponse, UpcomingLessonDto } from '@/api/types';
import { useCountdown, useWaitText } from '@/components/retry-wait';
import { formatInZone } from '@/domain/dates';
import { keepEnd, keepNames, keepTimes, keepTogether, nameLines } from '@/domain/keep-together';
import { endedEarly, formatLessonWhen } from '@/domain/lesson-when';
import { studentLessonName } from '@/domain/student-lesson-name';
import { capitalized } from '@/domain/text';
import { whiteboardWindow } from '@/domain/whiteboard';
import { format, useI18n } from '@/i18n';
import { useAppNavigation } from '@/navigation';
import { Hint, useHintsEnabled, useLessonMove } from '@/providers';
import { useServerNow } from '@/services/clock';
import { makeStyles, useTheme } from '@/theme';
import { Button, Card, CardPressArea, Divider, EmptyState, Icon, ListRow, PressableScale, Spinner, Text } from '@/ui';

import { countUpcomingOpenLessons, entryWhen, joinFacts, lessonRange } from '../study/schedule-model';
import { FollowingLesson } from '../study/following-lesson';
import { ScheduleRequests } from '../study/schedule-requests';
import { useLessonSheet } from '../study/use-lesson-sheet';
import { lessonUnderTab } from './lesson-choice';
import { secondsUntil } from './logic';
import { heldLessonLine, leadersLabel, nextLessonLine, requestRows, theoryOfLesson, topicsToName } from './sync-model';
import { useFirstHandIn } from './use-first-hand-in';

/** What a phone's line of small text holds of the lesson's name. */
const SMALL_LINE = 40;
/** The countdown appears in the last hour before the lesson starts. */
const COUNTDOWN_WINDOW_SECONDS = 60 * 60;
/** So long before the start the line about the entry is for everybody: he is here because it is about to begin. */
const ENTRY_WINDOW_SECONDS = 30 * 60;

export type LessonWaitingProps = {
  upcoming: UpcomingLessonDto | null;
  /** The student asked to join an open lesson that is on; the teacher has not answered yet (91 §2.2 item 4). */
  pendingJoinRequest: GetLessonResponse['pendingJoinRequest'];
  /** The student's whole schedule: `getLiveLesson` names the newest request only. Undefined — it could not be read. */
  lessons: readonly ScheduleLessonDto[] | undefined;
  /** `serverClockOffset` of the response that carried `upcoming`. */
  serverOffsetMs: number;
  /** The topics that have a theory file; the screen has read them before it shows the card. */
  library: TheoryLibraryResponse['topics'];
  /** The whiteboard of the next lesson is open already: its button stands in the header. */
  boardIsOpen: boolean;
  /** His lesson that is over, while its whiteboard is still open. */
  past: ScheduleLessonDto | null;
};

/**
 * The «Занятие» tab while no lesson is open (93-sync-student §2.9 items 1 – 3, §3.8 S2; the text diet of
 * docs/design/glass-over-paper.md §1a). Waiting: one card — «Следующее занятие — завтра, 16:00» (device
 * zone), «Индивидуальное · Математика» and who leads it, and in the last hour a countdown to its
 * START: under «сегодня, 17:40» a figure is read as the time left until 17:40, and «Обзор» and «Расписание» say the same one. The
 * upper part is pressed as a whole and opens the window of this lesson over the page. What will be here and when — «Завтра в 11:55
 * здесь сами откроются задачи и видеозвонок», five minutes before the start — is a plain line for whoever has handed in nothing yet, and for everybody in the
 * last half an hour; on all the other days of a year it is a hint (Илья, Полина, round 10). The whiteboard opens half an hour before the lesson, its button stands over the card then, and the line begins
 * with that: it had promised everything at once, and the button beside it looked like a mistake (Тимур, round 8). Under a
 * hairline the topics of the lesson that have a theory file, each opens it: what can be done meanwhile. The row is «Теория: …» with the
 * topic, as on the page of a number: a bare «Теория» opened a file here and a list on «Обзор» (Вера, round 7). Last, the lesson at the same hour, or after this
 * one (`FollowingLesson`). The card has its words and its height from the first frame: nothing in it is read after it has come. No
 * lesson of his own ahead: that, and the way on: «Записаться» while there is an open one, else «Расписание».
 *
 * The requests to join lessons that are on are a card of their own, «Ждём ответа учителя», over the student's next lesson: that one is
 * not cancelled by them. All of them, a row each: a row opens its lesson with «Отозвать просьбу» right here. With a next lesson of his own the
 * card is the one of «Обзор» and of a lesson that is on (`ScheduleRequests`): without the time, two of two lessons stood one under the other. When the lesson has ended and
 * nobody has answered, the card says that and spins no more — for twenty minutes the teacher may still let him in, and the page goes on
 * asking.
 *
 * For an hour after a lesson its whiteboard is open: a card of its own names the lesson, that it is over, and until when the board is there.
 * In the header it was a mint «Доска» without a name over «Следующее занятие, завтра» (Софья, Тимур, round 8).
 */
export function LessonWaiting(props: LessonWaitingProps) {
  const lessonSheet = useLessonSheet({ inLessonTab: true });
  return (
    <>
      <WaitingCards {...props} onOpenLesson={lessonSheet.open} />
      {/* One place for it in every state of the page: with the last sign-up cancelled the card turns into «Твоих занятий впереди нет», and the
          window drawn beside either card began anew — «Запись отменена» lasted a moment, and a second hurried tap signed him up again. */}
      {lessonSheet.sheet}
    </>
  );
}

function WaitingCards({ upcoming, pendingJoinRequest, lessons, serverOffsetMs, library, boardIsOpen, past, onOpenLesson }: LessonWaitingProps & { onOpenLesson: (lessonId: string) => void }) {
  const styles = useStyles();
  const theme = useTheme();
  const api = useApi();
  const navigation = useAppNavigation();
  const { dict, m, locale, zone } = useI18n();
  const t = dict.student.lesson;
  const copy = m.studentWork.lesson;
  const nowMs = useServerNow(serverOffsetMs, 15_000);
  const moveOf = useLessonMove();
  const hints = useHintsEnabled();
  const firstHandIn = useFirstHandIn();

  // Where he can sign up himself the button says so and leads there: a newcomer read the line and did not know what to do (Тимур).
  const canSignUp = countUpcomingOpenLessons(lessons ?? []) > 0;
  const signUp = () => navigation.open({ screen: 'student.deadlines', signUp: true });

  const requests = requestRows(lessons, pendingJoinRequest, nowMs, { locale, zone, days: dict.planner.common.days });
  const unanswered = requests.every((request) => request.over);
  const pending =
    upcoming !== null && !unanswered ? (
      // Over a lesson of his own it is the row it will be when that one opens, five minutes before its start.
      <ScheduleRequests requests={requests} onOpenLesson={onOpenLesson} testID="lesson-join-pending" rowTestID="lesson-join-pending" />
    ) : requests.length > 0 ? (
      <Card style={styles.card} testID="lesson-join-pending">
        <View style={styles.row}>
          {unanswered ? null : <Spinner size={14} />}
          <Text variant="sectionTitle" accessibilityRole="header" accessibilityLiveRegion="polite" style={styles.grow} testID="lesson-join-pending-title">
            {unanswered ? copy.over : t.joinPendingTitle}
          </Text>
        </View>
        <View>
          {requests.map((request, index) => (
            <ListRow
              key={request.lessonId}
              title={nameLines(request.name)}
              titleLines={3}
              // Whose answer it is: half of the lessons are called «Математика» (Вера, round 10).
              subtitle={joinFacts([request.when, keepNames(request.teacherNames.join(', '), request.teacherNames)])}
              subtitleLines={2}
              accessibilityLabel={[request.name, request.when, request.teacherNames.join(', ')].filter(Boolean).join('. ')}
              chevron
              divider={index < requests.length - 1}
              inset={0}
              onPress={() => onOpenLesson(request.lessonId)}
              testID={`lesson-join-pending-${request.lessonId}`}
            />
          ))}
        </View>
        <Text variant="small" color={unanswered ? 'label' : 'textMuted'} testID="lesson-join-pending-text">
          {unanswered ? copy.pendingOver : copy.pendingNext}
        </Text>
        {unanswered && canSignUp ? (
          <Button label={dict.schedule.card.signUp} variant="outline" leftIcon="calendarPlus" onPress={signUp} style={styles.button} testID="lesson-join-sign-up" />
        ) : null}
      </Card>
    ) : null;

  const pastCard = past ? <PastBoard lesson={past} nowMs={nowMs} onOpenLesson={onOpenLesson} /> : null;

  // Calls may be off for the lesson: then the line does not promise one. Until that is known it does: nearly every lesson has one, and
  // the words must not change while they are read.
  const lessonId = upcoming?.lessonId ?? '';
  const { data: hasCall = true } = useQuery({
    queryKey: qk('lessonCalls', 'getCall', lessonId),
    queryFn: ({ signal }) => api.lessonCalls.getCall(lessonId, { signal }),
    select: (page) => page.enabled,
    enabled: upcoming !== null,
  });

  if (!upcoming) {
    return (
      <View style={styles.cards}>
        {pending}
        {pastCard}
        {/* Of his own: «Сейчас занятия нет» stood there while «Расписание» showed two that were on (Тимур). A request says enough by itself. */}
        {pending ? null : (
          <EmptyState
            title={m.common.schedule.noneOwn}
            hint={hints ? (canSignUp ? copy.signUpHint : copy.noneHint) : undefined}
            action={
              canSignUp ? (
                <Button label={dict.schedule.card.signUp} leftIcon="calendarPlus" onPress={signUp} testID="lesson-open-schedule" />
              ) : (
                <Button label={t.openSchedule} variant="outline" rightIcon="chevronRight" onPress={() => navigation.open({ screen: 'student.deadlines' })} testID="lesson-open-schedule" />
              )
            }
            testID="lesson-waiting"
          />
        )}
      </View>
    );
  }

  const startsInSeconds = secondsUntil(upcoming.startsAt, nowMs);
  const line = nextLessonLine(upcoming.startsAt, nowMs, locale, zone, t);
  // The name «Обзор» and «Расписание» call it by, «Индивидуальное · Математика»; only the schedule knows that it is for him alone.
  const scheduled = lessons?.find((lesson) => lesson.id === upcoming.lessonId);
  const name = scheduled ? studentLessonName(scheduled, m.student.schedule.individual) : upcoming.nameNearTime;
  const theory = theoryOfLesson(upcoming.topicTitles, library);
  const topicTitles = topicsToName(name, upcoming.topicTitles, theory);
  const topics =
    topicTitles.length > 0
      ? format(topicTitles.length > 1 ? dict.schedule.nextUp.topicsMany : dict.schedule.nextUp.topicOne, { topics: topicTitles.join(', ') })
      : null;
  const leaders = leadersLabel(upcoming.teacherNames, t);
  // «ведёт» does not stay behind without the name.
  const leadersHeld = leaders && (upcoming.teacherNames.length === 1 ? keepTogether(leaders) : keepNames(leaders, upcoming.teacherNames));
  // Whoever had learnt the old time by heart reads that the figure over it is a new one (Саша). A schedule that is older than the
  // card, or younger, says nothing of its time.
  const move = scheduled?.startsAt === upcoming.startsAt ? moveOf(scheduled) : null;
  const moved = move && (move.from === null ? m.common.lessonMove.byTeacher : format(m.common.lessonMove.was, { when: formatLessonWhen(move.from, nowMs, locale, dict.planner.common.days, zone) }));
  const opens = entryWhen(upcoming.startsAt, nowMs, locale, zone, copy.entryWhen);
  const opensLine = format(hasCall ? copy.entryCall : copy.entry, { when: keepTogether(opens) });
  const entry = boardIsOpen ? format(copy.entryBoard, { entry: opensLine }) : opensLine;
  const entrySaid = firstHandIn || boardIsOpen || startsInSeconds <= ENTRY_WINDOW_SECONDS;
  const entryText = (
    <Text variant="small" color="textMuted" testID="lesson-entry-line">
      {keepEnd(keepTimes(entry))}
    </Text>
  );
  // The next one of his own goes by this one's place in his schedule; one that is not in it yet has nobody after it.
  const own = lessons?.filter((lesson) => lesson.enrolled) ?? [];
  const following = scheduled ? lessonUnderTab(own, scheduled, nowMs) : null;

  return (
    <View style={styles.cards}>
      {pending}
      {pastCard}
      <Card style={styles.card} testID="lesson-waiting">
        <CardPressArea
          onPress={() => onOpenLesson(upcoming.lessonId)}
          accessibilityLabel={line}
          // With the hints off it is said all the same.
          accessibilityParts={[moved, name, leaders, topics, entrySaid || hints ? null : entry]}
          style={styles.press}
          testID="lesson-upcoming"
        >
          <View style={styles.texts}>
            <Text variant="sectionTitle" testID="lesson-waiting-text">
              {heldLessonLine(line, theme.tablet)}
            </Text>
            {moved ? (
              <Text variant="small" color="label" testID="lesson-upcoming-moved">
                {keepTimes(moved)}
              </Text>
            ) : null}
            <Text variant="small" color="textMuted" numberOfLines={2} testID="lesson-upcoming-title">
              {nameLines(name, { fits: SMALL_LINE, lines: 2 })}
            </Text>
            {/* A line of its own: after a dot the leaders wrapped, and the dot hung at the end of the line above. */}
            {leadersHeld ? (
              <Text variant="small" color="textMuted" testID="lesson-upcoming-leaders">
                {capitalized(leadersHeld)}
              </Text>
            ) : null}
            {topics ? (
              <Text variant="small" color="label" testID="lesson-upcoming-topics">
                {topics}
              </Text>
            ) : null}
          </View>
          <Icon name="chevronRight" size={theme.sizes.icon.md} color="textMuted" />
        </CardPressArea>
        {startsInSeconds <= COUNTDOWN_WINDOW_SECONDS ? <StartCountdown startsAtDeviceMs={Date.parse(upcoming.startsAt) - serverOffsetMs} /> : null}
        {entrySaid ? entryText : <Hint>{entryText}</Hint>}
        {theory.length > 0 || following ? (
          <View style={styles.rows}>
            {theory.map(({ id, title, theoryFile }) => (
              <PressableScale
                key={id}
                accessibilityRole="button"
                onPress={() => navigation.openFiles([theoryFile], { title })}
                scaleTo={1}
                pressedStyle={styles.pressed}
                style={styles.topic}
                testID={`lesson-theory-${id}`}
              >
                <Icon name="bookOpen" size={theme.sizes.icon.md} color="textMuted" />
                <Text variant="bodyMedium" numberOfLines={2} style={styles.grow}>
                  {format(dict.student.homework.theoryForTopic, { topic: title })}
                </Text>
                <Icon name="chevronRight" size={theme.sizes.icon.md} color="textMuted" />
              </PressableScale>
            ))}
            {theory.length > 0 && following ? <Divider color="rowBorder" /> : null}
            {following ? <FollowingLesson lesson={following.lesson} sameTime={following.sameTime} nextId={upcoming.lessonId} lessons={own} now={nowMs} onOpen={(lesson) => onOpenLesson(lesson.id)} style={styles.following} testID="lesson-following" /> : null}
          </View>
        ) : null}
      </Card>
    </View>
  );
}

/**
 * «Индивидуальное · Математика» / «Прошло, 19:00–19:45» and its whiteboard, «Доска · до 20:45». Of a lesson that was finished before its time — that: with the
 * hour of its end still ahead «Прошло, 16:05–17:35» was not true (Кирилл, round 10).
 */
function PastBoard({ lesson, nowMs, onOpenLesson }: { lesson: ScheduleLessonDto; nowMs: number; onOpenLesson: (lessonId: string) => void }) {
  const styles = useStyles();
  const theme = useTheme();
  const navigation = useAppNavigation();
  const { m, locale, zone } = useI18n();
  const name = studentLessonName(lesson, m.student.schedule.individual);
  const said = endedEarly(lesson, nowMs) ? m.studentWork.lesson.boardOfEarly : format(m.studentWork.lesson.boardOf, { range: keepTogether(lessonRange(lesson, locale, zone)) });
  const until = formatInZone(whiteboardWindow(lesson)?.closesAt, 'time', locale, zone) ?? '';
  return (
    <Card style={styles.card} testID="lesson-past">
      <CardPressArea onPress={() => onOpenLesson(lesson.id)} accessibilityLabel={name} accessibilityParts={[said]} style={styles.press} testID="lesson-past-open">
        <View style={styles.texts}>
          <Text variant="bodyStrong" numberOfLines={3}>
            {nameLines(name)}
          </Text>
          <Text variant="small" color="textMuted" testID="lesson-past-when">
            {said}
          </Text>
        </View>
        <Icon name="chevronRight" size={theme.sizes.icon.md} color="textMuted" />
      </CardPressArea>
      <Button
        label={format(m.student.schedule.boardButton, { time: until })}
        leftIcon="pen"
        variant="outline"
        size="sm"
        onPress={() => navigation.open({ screen: 'board.main', lessonId: lesson.id })}
        style={styles.button}
        testID="lesson-past-board"
      />
    </Card>
  );
}

/** «через 2 минуты» — ticks every second, so it lives in its own component. */
function StartCountdown({ startsAtDeviceMs }: { startsAtDeviceMs: number }) {
  const styles = useStyles();
  const { m } = useI18n();
  const waitText = useWaitText();
  const seconds = useCountdown(startsAtDeviceMs);
  const text =
    seconds > 0
      ? format(m.studentWork.lesson.startsIn, { time: waitText.time(seconds) })
      : m.studentWork.lesson.startsSoon;
  return (
    <View style={styles.countdown} accessible accessibilityRole="timer" accessibilityLabel={text} testID="lesson-countdown">
      {seconds > 0 ? <Icon name="clock" size={16} color="accentSolid" /> : <Spinner size={14} />}
      {/* Figures of one width only while they run by the second: «через 1 0 минут» had a hole in it (Даша, round 6). */}
      <Text variant="smallStrong" color="accentSolid" tabular={seconds > 0 && seconds < 60} numberOfLines={1}>
        {text}
      </Text>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  cards: { gap: t.space.block },
  card: { gap: t.space.sm },
  press: { flexDirection: 'row', alignItems: 'center', gap: t.space.sm },
  texts: { flex: 1, minWidth: 0, gap: t.space.xxs },
  row: { flexDirection: 'row', alignItems: 'center', gap: t.space.xs },
  grow: { flex: 1, minWidth: 0 },
  countdown: { flexDirection: 'row', alignItems: 'center', gap: t.space.xxs },
  button: { alignSelf: 'flex-start', marginTop: t.space.xxs },
  rows: { borderTopWidth: t.borders.hairline, borderTopColor: t.colors.rowBorder, marginTop: t.space.xxs, paddingTop: t.space.xxs, marginBottom: -t.space.sm },
  following: { paddingVertical: t.space.sm },
  topic: { minHeight: t.sizes.minTouch, flexDirection: 'row', alignItems: 'center', gap: t.space.md, paddingVertical: t.space.xxs },
  pressed: { opacity: 0.6 },
}));

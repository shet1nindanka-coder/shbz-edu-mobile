import { useQuery } from '@tanstack/react-query';
import { View } from 'react-native';

import { qk, useApi } from '@/api';
import type { GetLessonResponse, TheoryLibraryResponse, UpcomingLessonDto } from '@/api/types';
import { useCountdown, useWaitText } from '@/components/retry-wait';
import { keepEnd, keepNames, keepTimes, keepTogether, nameLines } from '@/domain/keep-together';
import { formatInZone } from '@/domain/dates';
import { lessonOpensAt } from '@/domain/lesson-status';
import { capitalized } from '@/domain/text';
import { format, useI18n } from '@/i18n';
import { useAppNavigation } from '@/navigation';
import { useServerNow } from '@/services/clock';
import { makeStyles, useTheme } from '@/theme';
import { Button, Card, CardPressArea, Icon, ListRow, PressableScale, Spinner, Text } from '@/ui';

import { topicsBeyondTitle } from '../study/schedule-model';
import { useLessonSheet } from '../study/use-lesson-sheet';
import { secondsUntil } from './logic';
import { heldLessonLine, leadersLabel, nextLessonLine, requestRows, theoryOfLesson } from './sync-model';

/** What a phone's line of small text holds of the lesson's name. */
const SMALL_LINE = 40;
/** The countdown appears in the last hour before the lesson starts. */
const COUNTDOWN_WINDOW_SECONDS = 60 * 60;

export type LessonWaitingProps = {
  upcoming: UpcomingLessonDto | null;
  /** The student asked to join an open lesson that is on; the teacher has not answered yet (91 §2.2 item 4). */
  pendingJoinRequest: GetLessonResponse['pendingJoinRequest'];
  /** `serverClockOffset` of the response that carried `upcoming`. */
  serverOffsetMs: number;
  /** The topics that have a theory file; the screen has read them before it shows the card. */
  library: TheoryLibraryResponse['topics'];
};

/**
 * The «Занятие» tab while no lesson is open (93-sync-student §2.9 items 1 – 3, §3.8 S2; the text diet of
 * docs/design/glass-over-paper.md §1a). Waiting: one card — «Следующее занятие — завтра, 16:00» (device
 * zone), «Математика · ведёт Анна Петрова» (the name without the day above it is one word), and in the last hour a countdown to its
 * START: under «сегодня, 17:40» a figure is read as the time left until 17:40, and «Обзор» and «Расписание» say the same one. The
 * upper part is pressed as a whole and opens the window of this lesson over the page. What will be here and when — «В 11:55 здесь
 * сами откроются номера и видеозвонок», five minutes before the start — is a plain line: the page has nothing else, and a
 * newcomer's hints are off. The whiteboard is not in it: it opens earlier, and its button stands over the card then. Under a
 * hairline the topics of the lesson that have a theory file, each opens it: what can be done meanwhile. The card has its words and
 * its height from the first frame: nothing in it is read after it has come. No lesson: «Сейчас занятия нет», one line and the way to
 * «Расписание».
 *
 * The requests to join lessons that are on are a card of their own, «Ждём ответа учителя», over the student's next lesson: that one is
 * not cancelled by them. All of them, a row each: a row opens its lesson with «Отозвать просьбу» right here.
 */
export function LessonWaiting({ upcoming, pendingJoinRequest, serverOffsetMs, library }: LessonWaitingProps) {
  const styles = useStyles();
  const theme = useTheme();
  const api = useApi();
  const navigation = useAppNavigation();
  const { dict, m, locale, zone } = useI18n();
  const t = dict.student.lesson;
  const nowMs = useServerNow(serverOffsetMs, 15_000);
  const lessonSheet = useLessonSheet({ inLessonTab: true });

  // `getLiveLesson` names the newest request only; the schedule has them all. One read with «Расписание».
  const schedule = useQuery({ queryKey: qk('studentStudy', 'getSchedule'), queryFn: ({ signal }) => api.studentStudy.getSchedule({ signal }) });
  const requests = requestRows(schedule.data?.lessons, pendingJoinRequest, nowMs, { locale, zone, days: dict.planner.common.days });
  const pending =
    requests.length > 0 ? (
      <Card style={styles.card} testID="lesson-join-pending">
        <View style={styles.row}>
          <Spinner size={14} />
          <Text variant="sectionTitle" accessibilityRole="header" style={styles.grow}>
            {t.joinPendingTitle}
          </Text>
        </View>
        <View>
          {requests.map((request, index) => (
            <ListRow
              key={request.lessonId}
              title={nameLines(request.name)}
              titleLines={3}
              subtitle={request.when}
              accessibilityLabel={`${request.name}. ${request.when}`}
              chevron
              divider={index < requests.length - 1}
              inset={0}
              onPress={() => lessonSheet.open(request.lessonId)}
              testID={`lesson-join-pending-${request.lessonId}`}
            />
          ))}
        </View>
        <Text variant="small" color="textMuted" testID="lesson-join-pending-text">
          {m.studentWork.lesson.pendingNext}
        </Text>
      </Card>
    ) : null;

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
    // «Сейчас занятия нет» under a request to join one that is on would argue with it.
    return (
      <>
        {pending ?? (
          <Card style={styles.card} testID="lesson-waiting">
            <Text variant="sectionTitle" accessibilityRole="header">
              {t.noLessonTitle}
            </Text>
            <Text variant="small" color="textMuted" testID="lesson-no-upcoming">
              {t.noUpcoming}
            </Text>
            <Button
              label={t.openSchedule}
              variant="outline"
              size="sm"
              rightIcon="chevronRight"
              onPress={() => navigation.open({ screen: 'student.deadlines' })}
              style={styles.schedule}
              testID="lesson-open-schedule"
            />
          </Card>
        )}
        {lessonSheet.sheet}
      </>
    );
  }

  const startsInSeconds = secondsUntil(upcoming.startsAt, nowMs);
  const line = nextLessonLine(upcoming.startsAt, nowMs, locale, zone, t);
  const theory = theoryOfLesson(upcoming.topicTitles, library);
  // Named in the rows already.
  const topicTitles = topicsBeyondTitle(upcoming.nameNearTime, upcoming.topicTitles).filter((title) => !theory.some((topic) => topic.title === title));
  const topics =
    topicTitles.length > 0
      ? format(topicTitles.length > 1 ? dict.schedule.nextUp.topicsMany : dict.schedule.nextUp.topicOne, { topics: topicTitles.join(', ') })
      : null;
  const leaders = leadersLabel(upcoming.teacherNames, t);
  // «ведёт» does not stay behind without the name.
  const leadersHeld = leaders && (upcoming.teacherNames.length === 1 ? keepTogether(leaders) : keepNames(leaders, upcoming.teacherNames));
  const opensAt = formatInZone(lessonOpensAt(upcoming.startsAt), 'time', locale, zone) ?? '';

  return (
    <View style={styles.cards}>
      {pending}
      <Card style={styles.card} testID="lesson-waiting">
        <CardPressArea
          onPress={() => lessonSheet.open(upcoming.lessonId)}
          accessibilityLabel={line}
          accessibilityParts={[upcoming.nameNearTime, leaders, topics]}
          style={styles.press}
          testID="lesson-upcoming"
        >
          <View style={styles.texts}>
            <Text variant="sectionTitle" testID="lesson-waiting-text">
              {heldLessonLine(line, theme.tablet)}
            </Text>
            <Text variant="small" color="textMuted" numberOfLines={2} testID="lesson-upcoming-title">
              {nameLines(upcoming.nameNearTime, { fits: SMALL_LINE, lines: 2 })}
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
        <Text variant="small" color="textMuted" testID="lesson-entry-line">
          {keepEnd(keepTimes(format(hasCall ? m.studentWork.lesson.entryCall : m.studentWork.lesson.entry, { time: opensAt })))}
        </Text>
        {theory.length > 0 ? (
          <View style={styles.theory}>
            {theory.map(({ id, title, theoryFile }) => (
              <PressableScale
                key={id}
                accessibilityRole="button"
                accessibilityLabel={format(dict.student.homework.theoryForTopic, { topic: title })}
                onPress={() => navigation.openFiles([theoryFile], { title })}
                scaleTo={1}
                pressedStyle={styles.pressed}
                style={styles.topic}
                testID={`lesson-theory-${id}`}
              >
                <Icon name="bookOpen" size={theme.sizes.icon.md} color="textMuted" />
                <Text variant="bodyMedium" numberOfLines={2} style={styles.grow}>
                  {title}
                </Text>
                <Icon name="chevronRight" size={theme.sizes.icon.md} color="textMuted" />
              </PressableScale>
            ))}
          </View>
        ) : null}
      </Card>
      {lessonSheet.sheet}
    </View>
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
      <Text variant="smallStrong" color="accentSolid" tabular numberOfLines={1}>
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
  schedule: { alignSelf: 'flex-start', marginTop: t.space.xs },
  theory: { borderTopWidth: t.borders.hairline, borderTopColor: t.colors.rowBorder, marginTop: t.space.xxs, paddingTop: t.space.xxs, marginBottom: -t.space.sm },
  topic: { minHeight: t.sizes.minTouch, flexDirection: 'row', alignItems: 'center', gap: t.space.md },
  pressed: { opacity: 0.6 },
}));

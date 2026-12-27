import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useWindowDimensions, View } from 'react-native';

import { errorText, qk, useApi } from '@/api';
import type { StudentAttentionItem, CallsAttentionItem } from '@/api/types';
import { lessonAudience, lessonRowView } from '@/components/lesson-row';
import { useListPage } from '@/components/list-portions';
import { LoadFailure, loadFailureOf, refreshFailureOf } from '@/components/load-failure';
import { useLostPicks } from '@/components/lost-picks';
import { lessonRowName } from '@/domain/auto-title';
import { describeAttentionItem } from '@/domain/teacher-attention';
import { factsOf, keepTogether } from '@/domain/keep-together';
import { correctedNow } from '@/domain/server-clock';
import { pickNextLesson } from '@/domain/teacher-home';
import { zonedDayKey } from '@/domain/time-zone';
import { format, plural, useI18n } from '@/i18n';
import { useAppNavigation, useRefetchOnFocus } from '@/navigation';
import { Hint } from '@/providers';
import { askCall } from '@/screens/calls/open-call';
import { ShellAppBar } from '@/screens/shell';
import { useNowTick } from '@/services/clock';
import { usePullRefresh } from '@/services/query';
import { makeStyles, useTheme } from '@/theme';
import {
  Avatar,
  Button,
  Card,
  Chip,
  FactLine,
  Icon,
  IconTile,
  ListCard,
  ListCardTitle,
  ListRow,
  LoadingState,
  Notice,
  Screen,
  SectionCard,
  Text,
  TextButton,
  navIcons,
  useTextScale,
  useWideTablet,
} from '@/ui';

import { joinFacts, keepFact } from './facts-line';
import { LaterLessons, LiveLessons } from './home/later-lessons';
import { alsoLive, attentionFacts, attentionTarget, attentionTexts, callsDetails, callsShown, laterLessonsView, lessonEndClock, lessonHeadLines, lessonWho } from './home/overview-model';
import { PairRows } from './home/pair-rows';
import { PulseCard } from './home/pulse-card';

/**
 * `teacher.home` — «Обзор» (the site's `/teacher`; docs/design/glass-over-paper.md §7, 99 §7.2): what is next and who needs the
 * teacher. ONE feed of three full-width cards, on a phone and on a tablet (owner 23.12.2026: two blocks of different length
 * never stand side by side, the longer one outweighs the other); the page scrolls. On an iPad that lies on its side the rows of every card
 * go in pairs inside it (`PairRows`).
 *
 * 1. The nearest lesson with «Перейти к занятию» — it says itself what it is, by its name and «сегодня, 17:00» or a green «Идёт
 *    до 17:20» with whom (98 §3.7) — under a hairline the other lessons that are on right now (`LiveLessons`) and what comes
 *    after it (`LaterLessons`). With nothing ahead it is the invitation to compose one.
 * 2. «Требует внимания» — the site's queue (an overdue homework, numbers to check, red numbers, and one row for the parent
 *    calls that are due), each row with its one chip and a line of details.
 * 3. «Ученики» — the pulse of the focus students (the favorites and the students of the lessons of the coming week; an idle one
 *    shows the nearest lesson of THIS teacher or a homework due date): eight, on a tablet in two columns inside the card. «Показать
 *    ещё 1» unfolds the rest in place, «Список учеников» leads to the section.
 *
 * Every block but the lesson comes from `GET /teacher/home`; the lessons come from the lessons list (the «занятия» section's
 * read, the same cache entry) and are picked by the clock: when one ends, the next takes its place. Days are counted in the
 * device zone. The blocks enter with the `Screen` cascade.
 */
export function TeacherHomeScreen() {
  const styles = useStyles();
  const theme = useTheme();
  const wide = useWideTablet();
  const window = useWindowDimensions();
  const { scale } = useTextScale();
  const api = useApi();
  const { dict, m, locale, zone } = useI18n();
  const t = dict.teacherHome;
  const mt = m.teacher.home;
  const navigation = useAppNavigation();

  // «Показать ещё» of «Ученики»: lives with the screen (the site keeps it in the address).
  const [unfolded, setUnfolded] = useState(false);
  const home = useQuery({
    queryKey: unfolded ? qk('teacherStudents', 'getTeacherHome', { students: 'all' }) : qk('teacherStudents', 'getTeacherHome'),
    queryFn: () => api.teacherStudents.getTeacherHome(unfolded ? { students: 'all' } : undefined),
    placeholderData: keepPreviousData,
  });
  // The rows stay as they are while the rest is on its way, and when it did not arrive.
  const portion = useListPage(home, 'home');
  // The read of the «занятия» section: the nearest lesson comes from its list.
  const lessons = useQuery({
    queryKey: qk('planner', 'listLessons'),
    queryFn: () => api.planner.listLessons(),
  });

  useRefetchOnFocus([home, lessons]);
  const homeFailure = loadFailureOf(home);
  const { refreshing, refresh } = usePullRefresh([home, lessons]);

  // "Today" follows the server clock, as in the lessons list.
  const deviceNow = useNowTick(60_000);
  const now = correctedNow(lessons.data?.serverNow, lessons.dataUpdatedAt, deviceNow);

  const summary = portion.page;
  const pick = lessons.data ? pickNextLesson(lessons.data.lessons, now) : null;
  const nextLesson = pick?.lesson ?? null;
  const lost = useLostPicks(nextLesson && nextLesson.pendingCount > 0 ? [nextLesson] : []);
  const later = pick ? laterLessonsView(pick, { now, locale, days: dict.planner.common.days, spanSpoken: mt.spanSpoken, zone }) : null;

  const openBoard = (lesson: { id: string }) => navigation.open({ screen: 'planner.lessonBoard', lessonId: lesson.id });
  const compose = () => navigation.open({ screen: 'planner.lessonNew' });

  const texts = attentionTexts(t, m.teacher);
  /** A row of «Требует внимания»; `divider` — of a half of the wide card, which knows its lines itself. */
  const attentionRow = (item: StudentAttentionItem | CallsAttentionItem, divider?: boolean) => {
    const row = describeAttentionItem(item, locale, texts.shown);
    const spoken = describeAttentionItem(item, locale, texts.spoken);
    const calls = item.kind === 'calls' ? callsDetails(item, t.attention.andMore, mt) : null;
    const callsSeen = item.kind === 'calls' ? callsShown(item, t.attention.andMore, mt) : null;
    // The facts of a student stand apart («не решено: 6 · 1 ДЗ в работе»): a comma glued two figures. `FactLine` breaks between them
    // and leaves no dot at the end of a line. The calls have a sentence of their own.
    const seen = item.kind === 'calls' ? null : attentionFacts(item, row.details, locale, texts.shown, m.teacher.review.toReviewForms);
    const facts = callsSeen ? [callsSeen.details] : (seen?.facts ?? []).map(keepFact);
    const details = [seen?.toReview, ...facts].filter(Boolean).join(' · ');
    const line = (
      <FactLine
        facts={[
          seen?.toReview ? (
            <Text key="review" variant="smallStrong" style={{ color: theme.status.YELLOW.text }}>
              {keepTogether(seen.toReview)}
            </Text>
          ) : null,
          ...facts,
        ]}
        factLines={theme.tablet ? 2 : undefined}
      />
    );
    const chip = <Chip label={callsSeen?.chip ?? row.chip} tone={row.chipTone} size="sm" />;
    return (
      <ListRow
        key={row.key}
        left={
          item.kind === 'calls' ? (
            <View style={styles.rowIcon}>
              <Icon name={navIcons.teacher.calls} size={theme.sizes.icon.md} color="label" />
            </View>
          ) : (
            <Avatar name={row.title} tone="neutral" />
          )
        }
        title={row.title}
        titleLines={2}
        // The chip is a wide phrase («ДЗ просрочено · 9 дн.»): on a phone it goes under the name, so the name and the details
        // keep the row's width; a tablet has the room for it on the right.
        subtitleNode={
          theme.tablet ? (
            details ? line : undefined
          ) : (
            <View style={styles.attentionTexts}>
              {chip}
              {details ? line : null}
            </View>
          )
        }
        right={theme.tablet ? chip : undefined}
        accessibilityLabel={[spoken.title, spoken.chip, calls ?? joinFacts(spoken.details)].filter(Boolean).join('. ')}
        onPress={() => {
          // The page behind the dock keeps the student picked there last: whoever is due comes first.
          if (item.kind === 'calls') askCall({ kind: 'urgent' });
          navigation.open(attentionTarget(item));
        }}
        inset={wide ? 0 : undefined}
        divider={divider}
        testID={`teacher-home-attention-${row.key}`}
        // Two halves of a line are of one height: their hairlines are one line.
        style={wide ? styles.fill : undefined}
      />
    );
  };

  /** «Всё проверено»: nothing waits — and the next step as a link, unless the card above already asks to compose a lesson. */
  const attentionEmpty = (
    <View style={styles.empty} testID="teacher-home-attention-empty">
      <View style={styles.emptyTitle}>
        <Icon name="check" size={theme.sizes.icon.md} color="textMuted" />
        <Text variant="bodyStrong">{t.attention.emptyTitle}</Text>
      </View>
      <Hint>
        <Text variant="small" color="textMuted">
          {t.attention.emptyText}
        </Text>
      </Hint>
      {nextLesson ? <TextButton label={t.next.compose} onPress={compose} testID="teacher-home-compose" /> : null}
    </View>
  );

  const next = nextLesson ? lessonRowView(nextLesson, { now, lost: lost.countOf(nextLesson.id), locale, t: dict.planner, noNumbers: m.common.lesson.noNumbers, zone }) : null;
  const live = pick?.live === true;
  // A running lesson: until when, and with whom — unless its name is that student already.
  const liveCaption = pick?.live
    ? {
        until: format(mt.liveUntil, { time: lessonEndClock(pick.lesson, locale, zone) }),
        audience: lessonAudience({ ...pick.lesson, soloStudentName: lessonRowName(pick.lesson, pick.lesson.soloStudentName).student }, (count) =>
          plural(locale, count, dict.planner.common.studentForms),
        ),
      }
    : null;
  const liveSpoken = liveCaption ? [liveCaption.until, liveCaption.audience].filter(Boolean).join(', ') : null;
  const others = lessons.data
    ? alsoLive(lessons.data.lessons, pick, now).map((lesson) => ({
        id: lesson.id,
        who: lessonWho(lesson),
        until: format(mt.until, { time: lessonEndClock(lesson, locale, zone) }),
        untilSpoken: format(mt.liveUntil, { time: lessonEndClock(lesson, locale, zone) }),
      }))
    : [];
  const lessonCard =
    nextLesson && next ? (
      <Card style={styles.lesson} accessibilityLabel={live ? t.next.labelLive : t.next.label} testID="teacher-home-lesson">
        <View style={styles.lessonMain}>
          {/* One element for a screen reader: «Следующее занятие» is said, on the screen «завтра, 17:00» says it (98 §3.5). */}
          <View style={styles.lessonHead} accessible accessibilityLabel={[live ? t.next.labelLive : t.next.label, nextLesson.title, liveCaption?.until, ...next.spoken].filter(Boolean).join('. ')}>
            <IconTile icon={navIcons.teacher.lessons} />
            <View style={styles.lessonTexts}>
              <Text variant={theme.tablet ? 'sectionTitle' : 'bodyBold'} numberOfLines={3}>
                {lessonHeadLines(next.title, theme.tablet, window.width / scale)}
              </Text>
              <FactLine
                facts={
                  liveCaption
                    ? [
                        <Text key="until" variant="smallStrong" color="greenText">
                          {keepTogether(liveCaption.until)}
                        </Text>,
                        liveCaption.audience && keepTogether(liveCaption.audience),
                      ]
                    : factsOf(next.caption)
                }
                testID="teacher-home-lesson-when"
              />
            </View>
          </View>
          <Button
            label={mt.openBoard}
            accessibilityLabel={format(mt.openBoardOf, { title: nextLesson.title, when: liveSpoken ?? next.caption.replace(/\u00a0/g, ' ') })}
            size={theme.tablet ? 'md' : 'lg'}
            rightIcon={theme.tablet ? 'forward' : undefined}
            onPress={() => openBoard(nextLesson)}
            testID="teacher-home-open-board"
          />
        </View>
        <LiveLessons lessons={others} onOpen={openBoard} />
        {later ? (
          // Today by name: the schedule keeps the day that was picked there last.
          <LaterLessons later={later} onOpen={openBoard} onMore={() => navigation.open({ screen: 'planner.schedule', day: zonedDayKey(now, zone) })} />
        ) : null}
      </Card>
    ) : lessons.data ? (
      <Card style={styles.lesson} accessibilityLabel={t.next.label} testID="teacher-home-lesson-none">
        <View style={styles.lessonMain}>
          <View style={styles.lessonHead}>
            <IconTile icon={navIcons.teacher.lessons} tone="quiet" />
            <Text variant={theme.tablet ? 'sectionTitle' : 'bodyBold'} style={styles.lessonTexts}>
              {t.next.emptyTitle}
            </Text>
          </View>
          <Button
            label={t.next.compose}
            leftIcon="plus"
            size={theme.tablet ? 'md' : 'lg'}
            onPress={compose}
            testID="teacher-home-compose-first"
          />
        </View>
      </Card>
    ) : null;

  // The cached overview stays on screen when a refresh fails: say so instead of hiding it (not a lost connection).
  const refreshFailure = summary && !portion.growFailure ? refreshFailureOf(home) : null;

  let body;
  if (!summary) {
    body = homeFailure ? (
      <LoadFailure query={home} testID="teacher-home-error" />
    ) : (
      <LoadingState variant="list" count={4} accessibilityLabel={m.common.a11y.loading} testID="teacher-home-loading" />
    );
  } else {
    body = (
      <>
        {refreshFailure ? (
          <Notice tone="error" text={errorText(refreshFailure.error, m.common.errors.generic)} testID="teacher-home-refresh-error" />
        ) : null}
        {lessonCard}
        {summary.attention.length > 0 ? (
          <ListCard testID="teacher-home-attention">
            <ListCardTitle>{t.attention.title}</ListCardTitle>
            {wide ? (
              // The chip stood a thousand points away from its name.
              <View style={styles.pairs}>
                <PairRows rows={summary.attention.map((item) => ({ key: item.kind === 'calls' ? 'calls' : item.id, render: (divider) => attentionRow(item, divider) }))} />
              </View>
            ) : (
              summary.attention.map((item) => attentionRow(item))
            )}
          </ListCard>
        ) : (
          <SectionCard title={t.attention.title} card={{ testID: 'teacher-home-attention' }}>
            {attentionEmpty}
          </SectionCard>
        )}
        <PulseCard
          pulse={summary.pulse}
          now={now}
          loading={portion.growing}
          failure={portion.growFailure}
          onMore={() => {
            if (unfolded) void home.refetch();
            else setUnfolded(true);
          }}
        />
      </>
    );
  }

  return (
    <Screen
      testID="teacher-home-screen"
      header={<ShellAppBar title={m.shell.tabs.overview} />}
      maxWidth="full"
      onRefresh={refresh}
      refreshing={refreshing}
    >
      {body}
    </Screen>
  );
}

const useStyles = makeStyles((t) => ({
  lesson: { gap: t.tablet ? t.space.lg : t.space.md },
  lessonMain: t.tablet ? { flexDirection: 'row', alignItems: 'center', gap: t.space.lg } : { gap: t.space.md },
  lessonHead: { flex: t.tablet ? 1 : undefined, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: t.tablet ? t.space.lg : t.space.md },
  lessonTexts: { flex: 1, minWidth: 0, gap: t.space.xxxs },
  // The place of an avatar in a row that is not about a person.
  rowIcon: {
    width: t.sizes.avatarSm,
    height: t.sizes.avatarSm,
    borderRadius: t.radii.full,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: t.colors.soft2,
  },
  pairs: { paddingHorizontal: t.space.card },
  fill: { flexGrow: 1 },
  attentionTexts: { gap: t.space.xxs, alignItems: 'flex-start' },
  empty: { gap: t.space.xs, alignItems: 'flex-start' },
  emptyTitle: { flexDirection: 'row', alignItems: 'center', gap: t.space.sm },
}));

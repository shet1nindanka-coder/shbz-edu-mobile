import { useQuery } from '@tanstack/react-query';
import { useWindowDimensions, View } from 'react-native';

import { errorText, qk, useApi } from '@/api';
import type { LessonListItem, StudentAttentionItem, CallsAttentionItem } from '@/api/types';
import { LoadFailure, loadFailureOf, refreshFailureOf } from '@/components/load-failure';
import { describeAttentionItem } from '@/domain/teacher-attention';
import { lessonWhen } from '@/domain/lesson-when';
import { correctedNow } from '@/domain/server-clock';
import { format, useI18n } from '@/i18n';
import { useAppNavigation, useRefetchOnFocus } from '@/navigation';
import { Hint } from '@/providers';
import { ShellAppBar } from '@/screens/shell';
import { useNowTick } from '@/services/clock';
import { usePullRefresh } from '@/services/query';
import { makeStyles, useTheme } from '@/theme';
import {
  Avatar,
  Button,
  Card,
  Chip,
  Icon,
  IconTile,
  ListCard,
  ListRow,
  LoadingState,
  Notice,
  Panel,
  Panels,
  Screen,
  SectionCaption,
  Text,
  TextButton,
  navIcons,
  widthForText,
} from '@/ui';

import { joinFacts, unbrokenFacts } from './facts-line';
import { attentionTarget, lessonAudience, materialsLine, pulseFooterTitle, pulseRowView, upcomingLessons } from './home/overview-model';

/** How many lessons «Ближайшие занятия» lists after the nearest one (tablet). */
const UPCOMING_ROWS = 3;
/** The least window of a tablet whose queue has room for a chip beside the name and the facts. */
const CHIP_BESIDE_MIN_WINDOW = 1000;

/**
 * `teacher.home` — «Обзор» (the site's `/teacher`; layout: docs/design/glass-over-paper.md §7): what is next
 * and who needs the teacher. The nearest lesson with «Открыть доску»; «Требует внимания» — the site's queue
 * (an overdue homework, numbers to check, red numbers, and one row for the parent calls that are due), each
 * row with its one chip and a line of details; «Ученики» — the pulse of the focus students (the favorites and
 * the students of the lessons of the coming week; an idle one shows his nearest lesson or homework due date)
 * with «Все на главной (N)» when some are hidden, else «Ученики и прогресс»; and «Материалы» — the bank in
 * numbers. A tablet lays the queue and the upcoming lessons next to the students. The blocks enter with the
 * `Screen` cascade.
 *
 * Every block but the lesson comes from `GET /teacher/home`; the nearest lesson comes from the lessons list
 * (the «занятия» section's read, the same cache entry). Days are counted in the device zone.
 */
export function TeacherHomeScreen() {
  const styles = useStyles();
  const theme = useTheme();
  const api = useApi();
  const window = useWindowDimensions();
  const { dict, m, locale, zone } = useI18n();
  const t = dict.teacherHome;
  const mt = m.teacher.home;
  const navigation = useAppNavigation();

  const home = useQuery({
    queryKey: qk('teacherStudents', 'getTeacherHome'),
    queryFn: () => api.teacherStudents.getTeacherHome(),
  });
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

  const summary = home.data;
  const ahead = lessons.data ? upcomingLessons(lessons.data.lessons) : [];
  const nextLesson = ahead[0] ?? null;
  const later = ahead.slice(1, 1 + UPCOMING_ROWS);

  const openBoard = (lesson: LessonListItem) => navigation.open({ screen: 'planner.lessonBoard', lessonId: lesson.id });

  /** The one caption of a lesson: when it is («Сегодня в 17:00»). */
  const whenOf = (lesson: LessonListItem) => (lesson.startsAt ? lessonWhen(lesson.startsAt, lesson.status === 'ACTIVE', now, locale, mt, zone) : '');
  /** For screen readers the when-line also names the only student («Сегодня в 17:00 · Илья Смирнов»). */
  const spokenWhenOf = (lesson: LessonListItem) => {
    const who = lessonAudience(lesson);
    return who ? format(mt.lessonWith, { when: whenOf(lesson), who }) : whenOf(lesson);
  };

  const chipBeside = theme.tablet && window.width >= widthForText(CHIP_BESIDE_MIN_WINDOW, window.fontScale);
  /** Rows of «Требует внимания». `inset` 0 inside a tablet panel, which pads its content itself. */
  const attentionRows = (items: readonly (StudentAttentionItem | CallsAttentionItem)[], inset: number | undefined) =>
    items.map((item, index) => {
      const row = describeAttentionItem(item, locale, t);
      // A line wraps between the facts: «1 номер на проверку» does not leave its figure behind.
      const details = joinFacts(row.details);
      const chip = <Chip label={row.chip} tone={row.chipTone} size="sm" />;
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
          // The chip is a wide phrase («ДЗ просрочено · 9 дн.»): on a phone and in the panel of an upright iPad it goes
          // under the name, so the name and the details keep the row's width; a wider tablet has the room for it on the right.
          subtitle={details || undefined}
          subtitleNode={
            chipBeside ? undefined : (
              <View style={styles.attentionTexts}>
                {chip}
                {details ? (
                  <Text variant="small" color="textMuted">
                    {details}
                  </Text>
                ) : null}
              </View>
            )
          }
          subtitleLines={2}
          right={chipBeside ? chip : undefined}
          accessibilityLabel={[row.title, row.chip, details].filter(Boolean).join('. ')}
          inset={inset}
          divider={index < items.length - 1}
          onPress={() => navigation.open(attentionTarget(item))}
          testID={`teacher-home-attention-${row.key}`}
        />
      );
    });

  /** «Всё проверено»: nothing waits — and the next step as a link (the site's empty queue). */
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
      <TextButton label={t.next.compose} onPress={() => navigation.open({ screen: 'planner.lessonNew' })} testID="teacher-home-compose" />
    </View>
  );

  const lessonCard = nextLesson ? (
    <Card style={theme.tablet ? styles.lessonWide : styles.lesson} testID="teacher-home-lesson">
      <View style={styles.lessonHead}>
        <IconTile icon={navIcons.teacher.lessons} />
        <View style={styles.lessonTexts}>
          {/* A phone leads with the time, a tablet with the title (it has the room for the larger line; an upright iPad
              gives a long one a second: the topic at its end is what tells the lesson). */}
          <Text variant={theme.tablet ? 'sectionTitle' : 'bodyBold'} numberOfLines={theme.tablet ? 2 : 1}>
            {theme.tablet ? nextLesson.title : whenOf(nextLesson)}
          </Text>
          {/* On a phone the title is the second line: two lines, so the lesson the board opens is named. */}
          <Text variant="small" color="textMuted" numberOfLines={theme.tablet ? 1 : 2}>
            {theme.tablet ? whenOf(nextLesson) : nextLesson.title}
          </Text>
        </View>
      </View>
      <Button
        label={mt.openBoard}
        accessibilityLabel={format(mt.openBoardOf, { title: nextLesson.title, when: spokenWhenOf(nextLesson) })}
        size={theme.tablet ? 'md' : 'lg'}
        rightIcon={theme.tablet ? 'forward' : undefined}
        onPress={() => openBoard(nextLesson)}
        testID="teacher-home-open-board"
      />
    </Card>
  ) : null;

  /** «Ученики»: the pulse rows, then «Все мои ученики (N)»; nobody in focus yet — how to get someone there. */
  const pulseRows = (inset: number | undefined) => {
    if (!summary) return [];
    if (summary.pulse.total === 0) {
      return [
        <View key="empty" style={styles.empty} testID="teacher-home-pulse-empty">
          {/* Why the list is empty is not a hint: it stays with the hints off (96 R22). */}
          <Text variant="small" color="textMuted">
            {t.pulse.empty}
          </Text>
          <TextButton label={t.pulse.addStudent} onPress={() => navigation.open({ screen: 'teacher.students' })} testID="teacher-home-pulse-add" />
        </View>,
      ];
    }
    const rows = summary.pulse.rows.map((source) => {
      const row = pulseRowView(source, now, locale, t.pulse, zone, dict.students.row);
      return (
        <ListRow
          key={row.id}
          left={<Avatar name={row.name} tone="neutral" />}
          title={row.name}
          subtitle={row.meta}
          right={
            row.red > 0 ? (
              <Text variant="bodyStrong" color="redText" tabular>
                {row.red}
              </Text>
            ) : undefined
          }
          accessibilityLabel={[row.name, row.metaSpoken, row.redSpoken].filter(Boolean).join('. ')}
          inset={inset}
          onPress={() => navigation.open({ screen: 'teacher.student.about', studentId: row.id })}
          testID={`teacher-home-pulse-${row.id}`}
        />
      );
    });
    rows.push(
      <ListRow
        key="all"
        title={pulseFooterTitle(summary.pulse, t.pulse)}
        chevron
        inset={inset}
        divider={false}
        onPress={() => navigation.open({ screen: 'teacher.students' })}
        testID="teacher-home-pulse-all"
      />,
    );
    return rows;
  };

  /** «Материалы»: the shared bank in numbers; the row opens the topics. */
  const materialsRow = (inset: number | undefined) =>
    summary ? (
      <ListRow
        left={
          <View style={styles.rowIcon}>
            <Icon name={navIcons.teacher.topics} size={theme.sizes.icon.md} color="label" />
          </View>
        }
        title={t.reference.materials}
        subtitle={unbrokenFacts(materialsLine(summary.stats, locale, t.reference))}
        subtitleLines={2}
        chevron
        inset={inset}
        divider={false}
        onPress={() => navigation.open({ screen: 'content.topics' })}
        testID="teacher-home-materials"
      />
    ) : null;

  // The cached overview stays on screen when a refresh fails: say so instead of hiding it (not a lost connection).
  const refreshFailure = refreshFailureOf(home);
  const refreshError = refreshFailure ? (
    <Notice tone="error" text={errorText(refreshFailure.error, m.common.errors.generic)} testID="teacher-home-refresh-error" />
  ) : null;

  let body;
  if (!summary) {
    body = homeFailure ? (
      <LoadFailure query={home} testID="teacher-home-error" />
    ) : (
      <LoadingState variant="list" count={4} accessibilityLabel={m.common.a11y.loading} testID="teacher-home-loading" />
    );
  } else if (theme.tablet) {
    body = (
      <>
        {refreshError}
        {lessonCard}
        <Panels testID="teacher-home-panels">
          <Panel
            weight={3}
            header={
              <Text variant="sectionTitle" accessibilityRole="header">
                {t.attention.title}
              </Text>
            }
            contentStyle={styles.panelRows}
            testID="teacher-home-attention"
          >
            {summary.attention.length > 0 ? attentionRows(summary.attention, 0) : attentionEmpty}
            {later.length > 0 ? (
              <>
                <Text variant="kicker" color="textMuted" accessibilityRole="header" style={styles.subCaption}>
                  {mt.upcoming}
                </Text>
                {later.map((lesson, index) => (
                  <ListRow
                    key={lesson.id}
                    title={lesson.title}
                    subtitle={whenOf(lesson)}
                    accessibilityLabel={`${lesson.title}. ${spokenWhenOf(lesson)}`}
                    inset={0}
                    divider={index < later.length - 1}
                    onPress={() => openBoard(lesson)}
                    testID={`teacher-home-upcoming-${lesson.id}`}
                  />
                ))}
              </>
            ) : null}
          </Panel>
          <Panel
            weight={2}
            header={
              <Text variant="sectionTitle" accessibilityRole="header">
                {t.pulse.title}
              </Text>
            }
            contentStyle={styles.panelRows}
            testID="teacher-home-pulse"
          >
            {pulseRows(0)}
            <View style={styles.materials}>{materialsRow(0)}</View>
          </Panel>
        </Panels>
      </>
    );
  } else {
    body = (
      <>
        {refreshError}
        {lessonCard}
        <View style={styles.section}>
          <SectionCaption>{t.attention.title}</SectionCaption>
          {summary.attention.length > 0 ? (
            <ListCard testID="teacher-home-attention">{attentionRows(summary.attention, undefined)}</ListCard>
          ) : (
            <Card testID="teacher-home-attention">{attentionEmpty}</Card>
          )}
        </View>
        <View style={styles.section}>
          <SectionCaption>{t.pulse.title}</SectionCaption>
          {summary.pulse.total > 0 ? (
            <ListCard testID="teacher-home-pulse">{pulseRows(undefined)}</ListCard>
          ) : (
            <Card testID="teacher-home-pulse">{pulseRows(undefined)}</Card>
          )}
        </View>
        <ListCard>{materialsRow(undefined)}</ListCard>
      </>
    );
  }

  return (
    <Screen
      testID="teacher-home-screen"
      header={<ShellAppBar title={m.shell.tabs.overview} />}
      scroll={!theme.tablet}
      maxWidth="full"
      onRefresh={refresh}
      refreshing={refreshing}
    >
      {body}
    </Screen>
  );
}

const useStyles = makeStyles((t) => ({
  lesson: { gap: t.space.md },
  lessonWide: { flexDirection: 'row', alignItems: 'center', gap: t.space.lg },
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
  section: { gap: t.space.sm },
  attentionTexts: { gap: t.space.xxs, alignItems: 'flex-start' },
  empty: { gap: t.space.xs, alignItems: 'flex-start' },
  emptyTitle: { flexDirection: 'row', alignItems: 'center', gap: t.space.sm },
  // Rows bring their own height and hairlines: the panel's gap between blocks is not wanted between them.
  panelRows: { gap: 0 },
  subCaption: { paddingTop: t.space.lg, paddingBottom: t.space.xxs },
  materials: { paddingTop: t.space.md },
}));

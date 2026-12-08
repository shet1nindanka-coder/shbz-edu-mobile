import { useQuery } from '@tanstack/react-query';
import { View } from 'react-native';

import { errorText, qk, useApi } from '@/api';
import type { LessonListItem, StudentAttentionItem, CallsAttentionItem } from '@/api/types';
import { LoadFailure, loadFailureOf } from '@/components/load-failure';
import { describeAttentionItem } from '@/domain/teacher-attention';
import { lessonWhen } from '@/domain/lesson-when';
import { correctedNow } from '@/domain/server-clock';
import { format, useI18n } from '@/i18n';
import { useAppNavigation, useRefetchOnFocus } from '@/navigation';
import { ShellAppBar } from '@/screens/shell';
import { useNowTick } from '@/services/clock';
import { usePullRefresh } from '@/services/query';
import { makeStyles, useTheme } from '@/theme';
import {
  Avatar,
  Button,
  Card,
  Chip,
  Enter,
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
} from '@/ui';

import { attentionTarget, lessonAudience, materialsLine, pulseRowView, upcomingLessons } from './home/overview-model';

/** How many lessons «Ближайшие занятия» lists after the nearest one (tablet). */
const UPCOMING_ROWS = 3;

/**
 * `teacher.home` — «Обзор» (the site's `/teacher`; layout: docs/design/glass-over-paper.md §7): what is next
 * and who needs the teacher. The nearest lesson with «Открыть доску»; «Требует внимания» — the site's queue
 * (an overdue homework, numbers to check, red numbers, and one row for the parent calls that are due), each
 * row with its one chip and a line of details; «Ученики» — the pulse of the focus students (the favorites and
 * the students of the lessons of the coming week) with «Все мои ученики (N)»; and «Материалы» — the bank in
 * numbers. A tablet lays the queue and the upcoming lessons next to the students.
 *
 * Every block but the lesson comes from `GET /teacher/home`; the nearest lesson comes from the lessons list
 * (the «занятия» section's read, the same cache entry). Days are counted in the device zone.
 */
export function TeacherHomeScreen() {
  const styles = useStyles();
  const theme = useTheme();
  const api = useApi();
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

  /** Rows of «Требует внимания». `inset` 0 inside a tablet panel, which pads its content itself. */
  const attentionRows = (items: readonly (StudentAttentionItem | CallsAttentionItem)[], inset: number | undefined) =>
    items.map((item, index) => {
      const row = describeAttentionItem(item, locale, t);
      const details = row.details.join(' · ');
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
          // The chip is wide («ДЗ просрочено · 9 дн.»): on a phone the name wraps instead of being cut.
          titleLines={2}
          subtitle={details || undefined}
          subtitleLines={2}
          right={<Chip label={row.chip} tone={row.chipTone} size="sm" />}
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
      <Text variant="small" color="textMuted">
        {t.attention.emptyText}
      </Text>
      <TextButton label={t.next.compose} onPress={() => navigation.open({ screen: 'planner.lessonNew' })} testID="teacher-home-compose" />
    </View>
  );

  const lessonCard = nextLesson ? (
    <Enter index={0}>
      <Card style={theme.tablet ? styles.lessonWide : styles.lesson} testID="teacher-home-lesson">
        <View style={styles.lessonHead}>
          <IconTile icon={navIcons.teacher.lessons} />
          <View style={styles.lessonTexts}>
            {/* A phone leads with the time, a tablet with the title (it has the room for the larger line). */}
            <Text variant={theme.tablet ? 'sectionTitle' : 'bodyBold'} numberOfLines={1}>
              {theme.tablet ? nextLesson.title : whenOf(nextLesson)}
            </Text>
            <Text variant="small" color="textMuted" numberOfLines={1}>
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
    </Enter>
  ) : null;

  /** «Ученики»: the pulse rows, then «Все мои ученики (N)»; nobody in focus yet — how to get someone there. */
  const pulseRows = (inset: number | undefined) => {
    if (!summary) return [];
    if (summary.pulse.total === 0) {
      return [
        <View key="empty" style={styles.empty} testID="teacher-home-pulse-empty">
          <Text variant="small" color="textMuted">
            {t.pulse.empty}
          </Text>
          <TextButton label={t.pulse.addStudent} onPress={() => navigation.open({ screen: 'teacher.students' })} testID="teacher-home-pulse-add" />
        </View>,
      ];
    }
    const rows = summary.pulse.rows.map((source) => {
      const row = pulseRowView(source, now, locale, t.pulse, zone);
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
        title={format(t.pulse.allCount, { n: summary.pulse.total })}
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
        subtitle={materialsLine(summary.stats, locale, t.reference)}
        chevron
        inset={inset}
        divider={false}
        onPress={() => navigation.open({ screen: 'content.topics' })}
        testID="teacher-home-materials"
      />
    ) : null;

  // The cached overview stays on screen when a refresh fails (offline): say so instead of hiding it.
  const refreshError = home.isError ? (
    <Notice tone="error" text={errorText(home.error, m.common.errors.generic)} testID="teacher-home-refresh-error" />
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
        <Enter index={1}>
          <View style={styles.section}>
            <SectionCaption>{t.attention.title}</SectionCaption>
            {summary.attention.length > 0 ? (
              <ListCard testID="teacher-home-attention">{attentionRows(summary.attention, undefined)}</ListCard>
            ) : (
              <Card testID="teacher-home-attention">{attentionEmpty}</Card>
            )}
          </View>
        </Enter>
        <Enter index={2}>
          <View style={styles.section}>
            <SectionCaption>{t.pulse.title}</SectionCaption>
            {summary.pulse.total > 0 ? (
              <ListCard testID="teacher-home-pulse">{pulseRows(undefined)}</ListCard>
            ) : (
              <Card testID="teacher-home-pulse">{pulseRows(undefined)}</Card>
            )}
          </View>
        </Enter>
        <Enter index={3}>
          <ListCard>{materialsRow(undefined)}</ListCard>
        </Enter>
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
  empty: { gap: t.space.xs, alignItems: 'flex-start' },
  emptyTitle: { flexDirection: 'row', alignItems: 'center', gap: t.space.sm },
  // Rows bring their own height and hairlines: the panel's gap between blocks is not wanted between them.
  panelRows: { gap: 0 },
  subCaption: { paddingTop: t.space.lg, paddingBottom: t.space.xxs },
  materials: { paddingTop: t.space.md },
}));

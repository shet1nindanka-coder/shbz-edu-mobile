import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { View, type ScrollViewInstance, type ViewInstance } from 'react-native';

import { errorText, qk, useApi } from '@/api';
import type { HomeworkSummaryDto } from '@/api/types';
import { LoadFailure, isLoadFailed, refreshFailureOf } from '@/components/load-failure';
import { serverClockOffset } from '@/domain/server-clock';
import { format, useI18n } from '@/i18n';
import { useAppNavigation, useCurrentTab, type ScreenParams } from '@/navigation';
import { ShellAppBar, screenTitle, useHomeworkNews } from '@/screens/shell';
import { useServerNow } from '@/services/clock';
import { refreshQueries, usePullRefresh } from '@/services/query';
import { makeStyles, useTheme } from '@/theme';
import { EmptyState, Icon, ListCard, ListCardTitle, LoadingState, Notice, Panel, Panels, PressableScale, Screen, Segmented, Text } from '@/ui';

import { HomeworkCard } from './work/homework-card';
import { HomeworkDetail } from './work/homework-detail';
import { hiddenOverdue, splitHomeworks } from './work/logic';
import { useOpenHomework } from './work/use-open-homework';
import { useOnReturn, useScreenLive } from './work/use-screen-live';
import { useScrollTo } from './work/use-scroll-to';

type Segment = 'active' | 'done';

/** Route name of the tab (`useCurrentTab`). */
const TAB = 'homeworks';

/** Route params of `student.homeworks` (`?gone=1`, 94 §4.3). */
export type StudentHomeworksScreenProps = NonNullable<ScreenParams['student.homeworks']> & {
  /** Tablet: the homework a link asks for (`student.homework`), picked in the list. */
  homework?: ScreenParams['student.homework'];
};

/**
 * `student.homeworks` (docs/spec/03-student-homework-lesson.md §1 H1; layout: docs/design/
 * glass-over-paper.md §8): every homework issued to the student as rows of one card — a title, the
 * deadline and «37/50». «Активные» is what is still to do, the nearest deadline first and the overdue ones last
 * (95-sync-student §2.1): a homework moves down by itself when its deadline passes. «Выполненные» is what is closed. Number search lives in the header (shell action).
 *
 * `gone`: an open homework turned out to be cancelled (a notification link, a re-read answering 404) and
 * sent the student here; a dismissible notice says so (93-sync-student §2.5 item 1). It answers that one press: it goes with the
 * student's next step — a homework opened, the other half of the list, another section — or it would stand over what he has just
 * done.
 *
 * When the overdue ones lie past the first rows, a red line over the list says how many: one opens by it, several are led to and
 * lit for a moment. Left for another section, the page is on «Активные» again: a homework opened from the bell was not to be
 * found under «Выполненные».
 *
 * A tablet shows both halves in the left panel as two titled parts of one list and the selected homework in the right one, so a
 * row selects instead of pushing a screen; a link to a homework shows the same with it picked. The one that was open last is
 * open again when he comes back to the section (`useOpenHomework`).
 */
export function StudentHomeworksScreen({ gone, homework: linked }: StudentHomeworksScreenProps = {}) {
  const styles = useStyles();
  const theme = useTheme();
  const api = useApi();
  const queryClient = useQueryClient();
  const { dict, m } = useI18n();
  const t = dict.student.homeworks;
  const navigation = useAppNavigation();
  const live = useScreenLive();

  const [segment, setSegment] = useState<Segment>('active');
  const tab = useCurrentTab();
  const elsewhere = tab !== null && tab !== TAB;
  if (segment !== 'active' && elsewhere) setSegment('active');
  const news = useHomeworkNews();

  const scrollRef = useRef<ScrollViewInstance>(null);
  const detailScrollRef = useRef<ScrollViewInstance>(null);
  const overdueRef = useRef<ViewInstance>(null);
  const scrollTo = useScrollTo(scrollRef, { underStatusBar: !theme.tablet });

  // The notice is shown again whenever a new `gone` arrives (the param went away and came back).
  const [goneDismissed, setGoneDismissed] = useState(false);
  const [goneParam, setGoneParam] = useState(gone);
  if (goneParam !== gone) {
    setGoneParam(gone);
    setGoneDismissed(false);
  }
  if (gone && elsewhere && !goneDismissed) setGoneDismissed(true);
  // The address forgets it too: the same news once more is a new one, and a reload does not bring it back.
  const dropGone = live && Boolean(gone) && goneDismissed;
  useEffect(() => {
    if (dropGone) navigation.setParams({ gone: undefined });
  }, [dropGone, navigation]);
  const goneNotice =
    gone && !goneDismissed ? (
      <Notice
        tone="warning"
        text={t.gone}
        onDismiss={() => setGoneDismissed(true)}
        dismissLabel={m.common.actions.close}
        testID="homeworks-gone"
      />
    ) : null;

  const homeworks = useQuery({
    queryKey: qk('studentWork', 'listHomeworks'),
    queryFn: ({ signal }) => api.studentWork.listHomeworks({ signal }),
  });
  const data = homeworks.data;
  const { isStale } = homeworks;

  // Statuses change outside this screen (a check on the detail screen, a lesson, the teacher): the list
  // is re-read when the student comes back to it (00 §2.3 "refetch on focus").
  // A server-side change: a read already on its way (a realtime re-read) is kept, not cancelled.
  useOnReturn(live, () => {
    if (isStale) void refreshQueries(queryClient, { queryKey: qk('studentWork', 'listHomeworks'), exact: true });
  });

  const nowMs = useServerNow(data ? serverClockOffset(data.serverNow, homeworks.dataUpdatedAt) : 0);
  const { refreshing, refresh } = usePullRefresh([homeworks]);

  const hasHomeworks = Boolean(data && data.available && data.assignments.length > 0);
  const { active, archived } = splitHomeworks(data?.assignments ?? [], nowMs);
  const shown = segment === 'active' ? active : archived;

  // Tablet: the homework shown in the right panel — the picked one while it exists, else the first active.
  const [pickedId, setPickedId] = useOpenHomework(linked?.assignmentId ?? null, live && theme.tablet);
  const all = [...active, ...archived];
  // A linked homework is shown also when the list does not have it: its own request says whether it exists.
  const known = pickedId !== null && (pickedId === linked?.assignmentId || all.some((homework) => homework.id === pickedId));
  const selectedId = (known ? pickedId : null) ?? all[0]?.id ?? null;
  // The homework the screen chose itself is kept too: the order follows the clock, and a deadline that passes must not
  // swap the panel the student is working in.
  if (theme.tablet && selectedId !== null && pickedId !== selectedId) setPickedId(selectedId);
  // The student's next step: the word about a homework that is gone has been read.
  const open = (homework: HomeworkSummaryDto) => {
    setGoneDismissed(true);
    if (theme.tablet) setPickedId(homework.id);
    else navigation.push({ screen: 'student.homework', assignmentId: homework.id });
  };
  // Cached homework stays on screen when a refresh fails: say so instead of replacing it.
  const refreshFailure = data ? refreshFailureOf(homeworks) : null;
  const refreshNotice = refreshFailure ? (
    <Notice tone="error" text={errorText(refreshFailure.error, m.studentWork.list.refreshFailed)} testID="homeworks-refresh-error" />
  ) : null;

  const overdue = hiddenOverdue(active, nowMs);
  // One is opened by the line; several are led to, and lit for a moment: in a list that fits the screen nothing would move.
  const [lit, setLit] = useState(false);
  const { freshMark } = theme.motion.duration;
  useEffect(() => {
    if (!lit) return;
    const timer = setTimeout(() => setLit(false), freshMark);
    return () => clearTimeout(timer);
  }, [freshMark, lit]);
  const litIds = new Set(lit ? overdue?.map((homework) => homework.id) : []);
  const overdueLine = overdue ? (
    <PressableScale
      accessibilityRole="button"
      onPress={() => {
        if (overdue.length === 1) return open(overdue[0]);
        scrollTo(overdueRef.current);
        setLit(true);
      }}
      scaleTo={1}
      style={[styles.overdue, theme.tablet ? styles.overdueInPanel : null]}
      pressedStyle={styles.pressed}
      testID="homeworks-overdue"
    >
      <Text variant="smallStrong" color="redText">
        {format(dict.student.upcoming.overdueCount, { n: overdue.length })}
      </Text>
      <Icon name={overdue.length === 1 ? 'chevronRight' : 'chevronDown'} size={theme.sizes.icon.sm} color="redText" />
    </PressableScale>
  ) : null;

  if (theme.tablet && data && (hasHomeworks || linked)) {
    // Unfinished homeworks alone need no title; the done ones do: their rows have no caption that says it.
    const both = active.length > 0 && archived.length > 0;
    const rows = (list: HomeworkSummaryDto[], last: boolean) =>
      list.map((homework, index) => (
        <View key={homework.id} ref={homework.id === overdue?.[0].id ? overdueRef : undefined}>
          <HomeworkCard
            homework={homework}
            nowMs={nowMs}
            news={news.get(homework.id)}
            onOpen={open}
            selected={homework.id === selectedId}
            lit={litIds.has(homework.id)}
            divider={!last || index < list.length - 1}
          />
        </View>
      ));
    return (
      <Screen testID="student-homeworks-screen" header={<ShellAppBar title={screenTitle('student.homeworks', m.shell.tabs)} />} scroll={false} maxWidth="full">
        {goneNotice}
        {refreshNotice}
        <Panels>
          <Panel
            weight={2}
            padded={false}
            contentStyle={styles.listPanel}
            scrollRef={scrollRef}
            accessibilityLabel={screenTitle('student.homeworks', m.shell.tabs)}
            testID="homeworks-list"
          >
            {overdueLine}
            {both ? (
              <ListCardTitle first={!overdueLine} inset={theme.space.card} testID="homeworks-part-active">
                {m.studentWork.list.active}
              </ListCardTitle>
            ) : null}
            {both ? <View style={styles.underTitle} /> : null}
            {rows(active, archived.length === 0)}
            {archived.length > 0 ? (
              <ListCardTitle first={!both} inset={theme.space.card} testID="homeworks-part-done">
                {m.studentWork.list.done}
              </ListCardTitle>
            ) : null}
            {archived.length > 0 ? <View style={styles.underTitle} /> : null}
            {rows(archived, true)}
          </Panel>
          {selectedId ? (
            <HomeworkDetail
              key={selectedId}
              assignmentId={selectedId}
              grid
              checked={selectedId === linked?.assignmentId && linked.checked}
              initialNumber={selectedId === linked?.assignmentId ? linked.number : undefined}
              scrollRef={detailScrollRef}
            >
              {({ title, subtitle, action, body, footer }) => (
                <Panel
                  weight={3}
                  scrollRef={detailScrollRef}
                  footer={footer}
                  header={
                    <View style={styles.detailHead}>
                      <View style={styles.detailTitle}>
                        <Text variant="sectionTitle" accessibilityRole="header" numberOfLines={4}>
                          {title}
                        </Text>
                        {subtitle ? (
                          <Text variant="small" color="textMuted">
                            {subtitle}
                          </Text>
                        ) : null}
                      </View>
                      {action ? <View style={styles.detailAction}>{action}</View> : null}
                    </View>
                  }
                  testID="homeworks-detail"
                >
                  {body}
                </Panel>
              )}
            </HomeworkDetail>
          ) : null}
        </Panels>
      </Screen>
    );
  }

  return (
    <Screen
      testID="student-homeworks-screen"
      // A tablet gets here while loading, after a failure and without homework: the header stands as over the panels.
      maxWidth={theme.tablet ? 'full' : undefined}
      header={
        <ShellAppBar
          title={screenTitle('student.homeworks', m.shell.tabs)}
          aside={
            hasHomeworks ? (
              <Segmented<Segment>
                options={[
                  { value: 'active', label: m.studentWork.list.active },
                  { value: 'done', label: m.studentWork.list.done },
                ]}
                value={segment}
                onChange={(next) => {
                  setSegment(next);
                  setGoneDismissed(true);
                }}
                accessibilityLabel={m.studentWork.list.segmentsA11y}
                fill
                testID="homeworks-segments"
              />
            ) : undefined
          }
        />
      }
      scrollRef={scrollRef}
      onRefresh={refresh}
      refreshing={refreshing}
    >
      {goneNotice}
      {refreshNotice}

      {data ? (
        !data.available ? (
          // The homework tables are missing on the server: the section is unavailable, not broken.
          <Notice tone="warning" text={t.migrationNotice} testID="homeworks-unavailable" />
        ) : data.assignments.length === 0 ? (
          // What follows is said without a button to it: the bell and this list bring it. Not a hint — the page has nothing else.
          <EmptyState title={t.emptyTitle} hint={m.studentWork.list.emptyNext} testID="homeworks-empty" />
        ) : shown.length === 0 ? (
          segment === 'active' ? (
            <Notice tone="success" text={dict.student.submissions.allDone} testID="homeworks-all-done" />
          ) : (
            <EmptyState variant="plain" title={m.studentWork.list.doneEmpty} testID="homeworks-done-empty" />
          )
        ) : (
          <>
            {segment === 'active' ? overdueLine : null}
            <ListCard testID="homeworks-list">
              {shown.map((homework, index) => (
                <View key={homework.id} ref={homework.id === overdue?.[0].id ? overdueRef : undefined}>
                  <HomeworkCard
                    homework={homework}
                    nowMs={nowMs}
                    news={news.get(homework.id)}
                    onOpen={open}
                    lit={litIds.has(homework.id)}
                    divider={index < shown.length - 1}
                  />
                </View>
              ))}
            </ListCard>
          </>
        )
      ) : isLoadFailed(homeworks) ? (
        <LoadFailure query={homeworks} testID="homeworks-error" />
      ) : (
        <LoadingState variant="list" accessibilityLabel={m.common.a11y.loading} testID="homeworks-loading" />
      )}
    </Screen>
  );
}

const useStyles = makeStyles((t) => ({
  // A line of information over the card, level with the text of its rows.
  overdue: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: t.space.xxs, minHeight: t.sizes.minTouch, paddingHorizontal: t.space.card, marginBottom: -t.space.sm },
  overdueInPanel: { marginBottom: 0 },
  pressed: { opacity: 0.6 },
  listPanel: { gap: 0, paddingVertical: t.space.sm },
  // The fill of the selected row starts at its edge: off the title over it.
  underTitle: { height: t.space.xxs },
  // The title stands level with the first title of the list beside it, not in the middle of the higher buttons: they reach
  // into the padding of the panel. The height is theirs from the start, so the content does not move when they come.
  detailHead: { minHeight: t.sizes.minTouch - t.space.sm, flexDirection: 'row', alignItems: 'flex-start', gap: t.space.md },
  detailAction: { marginTop: -t.space.sm },
  detailTitle: { flex: 1, minWidth: 0 },
}));

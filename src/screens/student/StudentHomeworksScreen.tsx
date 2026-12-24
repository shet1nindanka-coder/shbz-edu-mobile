import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { View } from 'react-native';

import { errorText, qk, useApi } from '@/api';
import type { HomeworkSummaryDto } from '@/api/types';
import { LoadFailure, isLoadFailed, refreshFailureOf } from '@/components/load-failure';
import { serverClockOffset } from '@/domain/server-clock';
import { useI18n } from '@/i18n';
import { useAppNavigation, type ScreenParams } from '@/navigation';
import { ShellAppBar, screenTitle } from '@/screens/shell';
import { useServerNow } from '@/services/clock';
import { refreshQueries, usePullRefresh } from '@/services/query';
import { makeStyles, useTheme } from '@/theme';
import { EmptyState, ListCard, ListCardTitle, LoadingState, Notice, Panel, Panels, Screen, Segmented, Text } from '@/ui';

import { HomeworkCard } from './work/homework-card';
import { HomeworkDetail } from './work/homework-detail';
import { splitHomeworks } from './work/logic';
import { useOnReturn, useScreenLive } from './work/use-screen-live';

type Segment = 'active' | 'done';

/** Route params of `student.homeworks` (`?gone=1`, 94 §4.3). */
export type StudentHomeworksScreenProps = NonNullable<ScreenParams['student.homeworks']>;

/**
 * `student.homeworks` (docs/spec/03-student-homework-lesson.md §1 H1; layout: docs/design/
 * glass-over-paper.md §8): every homework issued to the student as rows of one card — a title, the
 * deadline and «37/50». «Активные» is what is still to do, the nearest deadline first and the overdue ones last
 * (95-sync-student §2.1): a homework moves down by itself when its deadline passes. «Выполненные» is what is closed. Number search lives in the header (shell action).
 *
 * `gone`: an open homework turned out to be cancelled (a notification link, a re-read answering 404) and
 * sent the student here; a dismissible notice says so (93-sync-student §2.5 item 1).
 *
 * A tablet shows both halves in the left panel as two titled parts of one list and the selected homework in the right one, so a
 * row selects instead of pushing a screen.
 */
export function StudentHomeworksScreen({ gone }: StudentHomeworksScreenProps = {}) {
  const styles = useStyles();
  const theme = useTheme();
  const api = useApi();
  const queryClient = useQueryClient();
  const { dict, m } = useI18n();
  const t = dict.student.homeworks;
  const navigation = useAppNavigation();
  const live = useScreenLive();

  const [segment, setSegment] = useState<Segment>('active');

  // The notice is shown again whenever a new `gone` arrives (the param went away and came back).
  const [goneDismissed, setGoneDismissed] = useState(false);
  const [goneParam, setGoneParam] = useState(gone);
  if (goneParam !== gone) {
    setGoneParam(gone);
    setGoneDismissed(false);
  }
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
  const open = (homework: HomeworkSummaryDto) => navigation.push({ screen: 'student.homework', assignmentId: homework.id });

  const hasHomeworks = Boolean(data && data.available && data.assignments.length > 0);
  const { active, archived } = splitHomeworks(data?.assignments ?? [], nowMs);
  const shown = segment === 'active' ? active : archived;

  // Tablet: the homework shown in the right panel — the picked one while it exists, else the first active.
  const [pickedId, setPickedId] = useState<string | null>(null);
  const all = [...active, ...archived];
  const selectedId = (pickedId && all.some((homework) => homework.id === pickedId) ? pickedId : null) ?? all[0]?.id ?? null;
  // The homework the screen chose itself is kept too: the order follows the clock, and a deadline that passes must not
  // swap the panel the student is working in.
  if (theme.tablet && selectedId !== null && pickedId !== selectedId) setPickedId(selectedId);
  // Cached homework stays on screen when a refresh fails: say so instead of replacing it.
  const refreshFailure = data ? refreshFailureOf(homeworks) : null;
  const refreshNotice = refreshFailure ? (
    <Notice tone="error" text={errorText(refreshFailure.error, m.studentWork.list.refreshFailed)} testID="homeworks-refresh-error" />
  ) : null;

  if (theme.tablet && data && hasHomeworks) {
    // Unfinished homeworks alone need no title; the done ones do: their rows have no caption that says it.
    const both = active.length > 0 && archived.length > 0;
    const rows = (list: HomeworkSummaryDto[], last: boolean) =>
      list.map((homework, index) => (
        <HomeworkCard
          key={homework.id}
          homework={homework}
          nowMs={nowMs}
          onOpen={(picked) => setPickedId(picked.id)}
          selected={homework.id === selectedId}
          divider={!last || index < list.length - 1}
        />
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
            accessibilityLabel={screenTitle('student.homeworks', m.shell.tabs)}
            testID="homeworks-list"
          >
            {both ? (
              <ListCardTitle first inset={theme.space.card} testID="homeworks-part-active">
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
            <HomeworkDetail key={selectedId} assignmentId={selectedId} grid>
              {({ title, subtitle, action, body }) => (
                <Panel
                  weight={3}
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
                onChange={setSegment}
                accessibilityLabel={m.studentWork.list.segmentsA11y}
                fill
                testID="homeworks-segments"
              />
            ) : undefined
          }
        />
      }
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
          <EmptyState title={t.emptyTitle} testID="homeworks-empty" />
        ) : shown.length === 0 ? (
          segment === 'active' ? (
            <Notice tone="success" text={dict.student.submissions.allDone} testID="homeworks-all-done" />
          ) : (
            <EmptyState variant="plain" title={m.studentWork.list.doneEmpty} testID="homeworks-done-empty" />
          )
        ) : (
          <ListCard testID="homeworks-list">
            {shown.map((homework, index) => (
              <HomeworkCard key={homework.id} homework={homework} nowMs={nowMs} onOpen={open} divider={index < shown.length - 1} />
            ))}
          </ListCard>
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
  listPanel: { gap: 0, paddingVertical: t.space.sm },
  // The fill of the selected row starts at its edge: off the title over it.
  underTitle: { height: t.space.xxs },
  // The title stands level with the first title of the list beside it, not in the middle of the higher buttons: they reach
  // into the padding of the panel. The height is theirs from the start, so the content does not move when they come.
  detailHead: { minHeight: t.sizes.minTouch - t.space.sm, flexDirection: 'row', alignItems: 'flex-start', gap: t.space.md },
  detailAction: { marginTop: -t.space.sm },
  detailTitle: { flex: 1, minWidth: 0 },
}));

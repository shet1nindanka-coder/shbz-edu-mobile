import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { BackHandler, View, type ScrollViewInstance, type ViewInstance } from 'react-native';

import { errorText, qk, useApi } from '@/api';
import type { HomeworkSummaryDto } from '@/api/types';
import { LoadFailure, isLoadFailed, refreshFailureOf } from '@/components/load-failure';
import { FOLDED_LIST_STEP, nextFoldedShow } from '@/domain/folded-list';
import { serverClockOffset } from '@/domain/server-clock';
import { format, useI18n } from '@/i18n';
import { useAppNavigation, useCurrentTab, useFrontPage, useScreenFocused, useTabAgain, type ScreenParams } from '@/navigation';
import { DetailAppBar, ShellAppBar, TeacherContact, screenTitle, useBackTitle, useHomeworkNews } from '@/screens/shell';
import { useServerNow } from '@/services/clock';
import { refreshQueries, usePullRefresh } from '@/services/query';
import { makeStyles, useTheme } from '@/theme';
import { Button, EmptyState, Icon, ListCard, ListCardTitle, LoadingState, Notice, Panel, Panels, PressableScale, Screen, Segmented, Text } from '@/ui';

import { HomeworkCard } from './work/homework-card';
import { HomeworkDetail } from './work/homework-detail';
import { HomeworkPage } from './work/homework-page';
import { HomeworkPanel } from './work/homework-panel';
import { createHomeworkParts } from './work/homework-parts';
import { hiddenOverdue, overdueHomeworks, portionWith, splitHomeworks } from './work/logic';
import { takeOverdueAsk } from './work/overdue-ask';
import { useWaitingHomeworks } from './work/use-homework-row-state';
import { useOpenHomework } from './work/use-open-homework';
import { useOnReturn, useScreenLive } from './work/use-screen-live';
import { useScrollTo } from './work/use-scroll-to';

type Segment = 'active' | 'done';

/** Route name of the tab (`useCurrentTab`). */
const TAB = 'homeworks';

/** Route params of `student.homeworks` (`?gone=1`, 94 §4.3). */
export type StudentHomeworksScreenProps = NonNullable<ScreenParams['student.homeworks']> & {
  /** The homework a link or a row asks for (`student.homework`): its page on a phone, picked in the list of a tablet. */
  homework?: ScreenParams['student.homework'];
};

/**
 * `student.homeworks` (docs/spec/03-student-homework-lesson.md §1 H1; layout: docs/design/
 * glass-over-paper.md §8): every homework issued to the student as rows of one card — a title, the
 * deadline and «37/50». «Активные» is what is still to do, the nearest deadline first and the overdue ones last
 * (95-sync-student §2.1): a homework moves down by itself when its deadline passes. Under them all stands what waits for the teacher: it is not his to do
 * (round 9). «Выполненные» is what is closed, by its days, the newest first, in portions of thirty. Number search lives in the header (shell action).
 *
 * `gone`: an open homework turned out to be cancelled (a notification link, a re-read answering 404) and
 * sent the student here; a dismissible notice says so (93-sync-student §2.5 item 1). It answers that one press: it goes with the
 * student's next step — a homework opened, the other half of the list, another section — or it would stand over what he has just
 * done.
 *
 * When the overdue ones lie past the first rows, a red line over the list says how many: one opens by it, several are led to and
 * lit for a moment. «Просрочено: 2» of «Обзор» comes here for the same (`askForOverdue`): it had led to the top of the list (Илья, round 10). Left for another section, the page is on «Активные» again — on «Выполненные» when nothing else is left —, and on
 * «Активные» after a homework of that half was opened from
 * the bell, over the page that stood on «Выполненные»: «‹ Домашние задания» leads to where that one lies. One he has just finished does
 * not turn the list over.
 *
 * A tablet shows both halves in the left panel as two titled parts of one list and the selected homework in the right one, so a
 * row selects instead of pushing a screen; a link to a homework shows the same with it picked, and the way back it came by. The one
 * that was open last is open again when he comes back to the section (`useOpenHomework`). The only homework there is has the whole
 * width: a list of one row said its title a second time.
 *
 * A tablet that is split becomes as narrow as a phone, and wide again. The homework that was open stays open: as its page, in place of
 * the list, whose «‹ Домашние задания» leads to the half it lies in. What he has begun in it lives in `HomeworkDetail`, beside whatever
 * shows it. A window that was narrow from the start has the list, as a phone.
 */
export function StudentHomeworksScreen({ gone, homework: linked }: StudentHomeworksScreenProps = {}) {
  // Asked by the page as it opens: by the time its data have come something may lie over it.
  const openedFrom = useBackTitle();
  const styles = useStyles();
  const theme = useTheme();
  const api = useApi();
  const queryClient = useQueryClient();
  const { dict, m } = useI18n();
  const t = dict.student.homeworks;
  const navigation = useAppNavigation();
  const live = useScreenLive();

  /** Null — a new visit: the list decides which half it opens on. */
  const [chosenSegment, setSegment] = useState<Segment | null>(null);
  /** So many of the done ones have been asked for; kept until he leaves the section. */
  const [doneAsked, setDoneAsked] = useState(FOLDED_LIST_STEP);
  const tab = useCurrentTab();
  const elsewhere = tab !== null && tab !== TAB;
  if (chosenSegment !== null && elsewhere) setSegment(null);
  if (doneAsked !== FOLDED_LIST_STEP && elsewhere) setDoneAsked(FOLDED_LIST_STEP);
  const news = useHomeworkNews();

  const scrollRef = useRef<ScrollViewInstance>(null);
  const detailScrollRef = useRef<ScrollViewInstance>(null);
  const overdueRef = useRef<ViewInstance>(null);
  const scrollTo = useScrollTo(scrollRef, { underStatusBar: !theme.tablet });

  // The notice is shown again whenever a new `gone` arrives (the param went away and came back).
  const [goneDismissed, setGoneDismissed] = useState(false);
  const [goneParam, setGoneParam] = useState(gone);
  const goneArrived = goneParam !== gone;
  if (goneArrived) {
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

  // The page of one homework on a phone has no use for the list.
  const withList = !linked || theme.tablet;
  const homeworks = useQuery({
    queryKey: qk('studentWork', 'listHomeworks'),
    queryFn: ({ signal }) => api.studentWork.listHomeworks({ signal }),
    enabled: withList,
  });
  const data = homeworks.data;
  const { isStale } = homeworks;

  // Statuses change outside this screen (a check on the detail screen, a lesson, the teacher): the list
  // is re-read when the student comes back to it (00 §2.3 "refetch on focus").
  // A server-side change: a read already on its way (a realtime re-read) is kept, not cancelled.
  useOnReturn(live, () => {
    if (isStale && withList) void refreshQueries(queryClient, { queryKey: qk('studentWork', 'listHomeworks'), exact: true });
  });

  const nowMs = useServerNow(data ? serverClockOffset(data.serverNow, homeworks.dataUpdatedAt) : 0);
  const { refreshing, refresh } = usePullRefresh([homeworks]);

  const hasHomeworks = Boolean(data && data.available && data.assignments.length > 0);
  const aiMode = data?.aiMode ?? 'on';
  const waiting = useWaitingHomeworks(data?.assignments ?? [], aiMode, nowMs);
  const { active, archived } = splitHomeworks(data?.assignments ?? [], nowMs, waiting);
  // Nothing is left to do: the visit begins with what is done, not with an empty half (Вера, round 8). Once per visit: nothing is turned
  // over under his eyes.
  const segment = chosenSegment ?? (active.length === 0 && archived.length > 0 ? 'done' : 'active');
  if (chosenSegment === null && data && live && !elsewhere) setSegment(segment);

  // The homework that is shown: the picked one while it exists, else the first active.
  const { open: picked, last, pick, close, stopAt } = useOpenHomework(linked?.assignmentId ?? null, { live, tablet: theme.tablet });
  const pickedId = picked?.id ?? null;
  const all = [...active, ...archived];
  // The list is in front again, and something was opened over it meanwhile.
  const [lastSeen, setLastSeen] = useState(last);
  if (live && lastSeen !== last) {
    setLastSeen(last);
    if (!theme.tablet && segment === 'done' && active.some((homework) => homework.id === last?.id)) setSegment('active');
  }
  // A linked homework is shown also when the list does not have it: its own request says whether it exists.
  const known = pickedId !== null && (pickedId === linked?.assignmentId || !data || all.some((homework) => homework.id === pickedId));
  const selectedId = (known ? pickedId : null) ?? all[0]?.id ?? null;
  // The homework that is open beside the list has its row in it, however old it is.
  const doneShown = portionWith(archived, doneAsked, theme.tablet ? selectedId : null);
  const doneRows = archived.slice(0, doneShown);
  const doneNext = nextFoldedShow(doneShown, archived.length);
  const moreDone =
    doneNext === null ? null : (
      <Button
        variant="outline"
        label={dict.students.scope.showMore}
        onPress={() => setDoneAsked(doneNext)}
        style={theme.tablet ? styles.moreInPanel : undefined}
        testID="homeworks-done-more"
      />
    );
  const shown = segment === 'active' ? active : doneRows;
  // The homework the screen chose itself is kept too: the order follows the clock, and a deadline that passes must not
  // swap the panel the student is working in.
  if (theme.tablet && data && selectedId !== null && pickedId !== selectedId) pick({ id: selectedId, byHand: false });
  // The window became narrow with a homework he had opened: its page stands in place of the list until he leaves it — for the list, by «дз»
  // once more, for another section. One the page had chosen itself pops nothing up (design doc §5, «The window became wider or narrower») — but
  // the only one there is: a tablet shows it without a list, and he was reading it (Софья).
  const isOnly = all.length === 1 && selectedId === all[0].id;
  const isHis = picked !== null && (picked.byHand || (isOnly && !picked.closed));
  const front = useFrontPage();
  const [pageId, setPageId] = useState<string | null>(null);
  const [wasTablet, setWasTablet] = useState(theme.tablet);
  if (wasTablet !== theme.tablet) {
    setWasTablet(theme.tablet);
    setPageId(!theme.tablet && !linked && front && hasHomeworks && isHis && known ? pickedId : null);
  }
  if (pageId !== null && (elsewhere || (goneArrived && gone))) setPageId(null);
  const closePage = () => {
    setSegment(archived.some((homework) => homework.id === pageId) ? 'done' : 'active');
    setPageId(null);
    // Closed for good: the next change of the window does not open it again.
    close();
  };
  useTabAgain(() => {
    if (pageId !== null) closePage();
  });
  const focused = useScreenFocused();
  const closePageRef = useRef(closePage);
  useEffect(() => {
    closePageRef.current = closePage;
  });
  const backCloses = pageId !== null && focused;
  useEffect(() => {
    if (!backCloses) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      closePageRef.current();
      return true;
    });
    return () => subscription.remove();
  }, [backCloses]);
  // The student's next step: the word about a homework that is gone has been read.
  const open = (homework: HomeworkSummaryDto) => {
    setGoneDismissed(true);
    if (theme.tablet) pick({ id: homework.id, byHand: true });
    else navigation.push({ screen: 'student.homework', assignmentId: homework.id });
  };
  const [parts] = useState(createHomeworkParts);
  // A link has its homework from the first frame, whatever the list says; of the section it is the picked one, or the page left of it.
  const detailId = linked ? selectedId : theme.tablet ? (hasHomeworks ? selectedId : null) : pageId;
  const asLinked = detailId !== null && detailId === linked?.assignmentId;
  const detail =
    detailId === null ? null : (
      <HomeworkDetail
        // What was begun in one homework is not of another. The frames beside it take the parts of the one that is there.
        key={detailId}
        assignmentId={detailId}
        grid={theme.tablet}
        checked={asLinked && linked?.checked}
        initialNumber={asLinked ? linked?.number : undefined}
        stoppedAt={picked?.id === detailId ? picked.numberId : undefined}
        onNumber={(numberId) => stopAt(detailId, numberId)}
        scrollRef={detailScrollRef}
        parts={parts}
        // The only one there is stands without a list: there is no row left to press.
        chosenByPage={theme.tablet && !isOnly && !(picked?.id === detailId && picked.byHand)}
        onUsed={() => {
          if (picked && picked.id === detailId && !picked.byHand) pick({ id: detailId, byHand: true });
        }}
      />
    );
  // Cached homework stays on screen when a refresh fails: say so instead of replacing it.
  const refreshFailure = data ? refreshFailureOf(homeworks) : null;
  const refreshNotice = refreshFailure ? (
    <Notice tone="error" text={errorText(refreshFailure.error, m.studentWork.list.refreshFailed)} testID="homeworks-refresh-error" />
  ) : null;

  const overdue = hiddenOverdue(active, nowMs, waiting);
  const late = overdueHomeworks(active, nowMs, waiting);
  // One is opened by the line; several are led to, and lit for a moment: in a list that fits the screen nothing would move.
  const [lit, setLit] = useState(false);
  const { freshMark } = theme.motion.duration;
  useEffect(() => {
    if (!lit) return;
    const timer = setTimeout(() => setLit(false), freshMark);
    return () => clearTimeout(timer);
  }, [freshMark, lit]);
  const litIds = new Set(lit ? late.map((homework) => homework.id) : []);
  const showLate = () => {
    if (late.length === 1) return open(late[0]);
    // In sight already, they are only lit.
    if (overdue) scrollTo(overdueRef.current);
    setLit(late.length > 0);
  };
  const showLateRef = useRef(showLate);
  useEffect(() => {
    showLateRef.current = showLate;
  });
  // Another page has sent him here for them. First the half they lie in, then, once it is drawn, the way the red line goes.
  const [wantsLate, setWantsLate] = useState(false);
  const isReady = live && withList && data !== undefined;
  useEffect(() => {
    if (!isReady) return;
    const timer = setTimeout(() => {
      if (!takeOverdueAsk()) return;
      setSegment('active');
      setWantsLate(true);
    }, 0);
    return () => clearTimeout(timer);
  }, [isReady]);
  useEffect(() => {
    if (!wantsLate) return;
    const timer = setTimeout(() => {
      setWantsLate(false);
      showLateRef.current();
    }, 0);
    return () => clearTimeout(timer);
  }, [wantsLate]);
  const overdueLine = overdue ? (
    <PressableScale
      accessibilityRole="button"
      onPress={showLate}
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

  const section = screenTitle('student.homeworks', m.shell.tabs);
  if (!theme.tablet && detailId !== null) {
    return (
      <>
        <HomeworkPage
          key={`page-${detailId}`}
          assignmentId={detailId}
          parts={parts}
          backTitle={linked ? openedFrom : section}
          onBack={linked ? undefined : closePage}
          scrollRef={detailScrollRef}
        />
        {detail}
      </>
    );
  }

  if (theme.tablet && data && (hasHomeworks || linked)) {
    // Unfinished homeworks alone need no title; the done ones do: their rows have no caption that says it.
    const both = active.length > 0 && archived.length > 0;
    const rows = (list: HomeworkSummaryDto[], last: boolean) =>
      list.map((homework, index) => (
        <View key={homework.id} ref={homework.id === overdue?.[0].id ? overdueRef : undefined}>
          <HomeworkCard
            homework={homework}
            aiMode={aiMode}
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
      <>
        <Screen
          testID="student-homeworks-screen"
          // Opened by a link it leads back to where that was: «‹ Расписание». The section itself has nowhere to go back to.
          header={linked ? <DetailAppBar title={section} backTitle={openedFrom} /> : <ShellAppBar title={section} />}
          scroll={false}
          maxWidth="full"
        >
          {goneNotice}
          {refreshNotice}
          <Panels>
            {/* The only homework there is, and it is open: its title and its deadline are on its own panel. */}
            {isOnly ? null : (
              <Panel
                key="list"
                weight={2}
                padded={false}
                contentStyle={styles.listPanel}
                scrollRef={scrollRef}
                accessibilityLabel={section}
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
                {rows(doneRows, moreDone === null)}
                {moreDone}
              </Panel>
            )}
            {selectedId ? <HomeworkPanel key={selectedId} assignmentId={selectedId} parts={parts} scrollRef={detailScrollRef} /> : null}
          </Panels>
        </Screen>
        {detail}
      </>
    );
  }

  return (
    <>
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
            // A newcomer has nobody to ask under a number yet: the one thing to press here is the teacher himself (Марк, round 8).
            <EmptyState title={m.studentWork.list.empty} action={<TeacherContact variant="button" />} testID="homeworks-empty" />
          ) : shown.length === 0 ? (
            segment === 'active' ? (
              <Notice tone="success" text={dict.student.submissions.allDone} testID="homeworks-all-done" />
            ) : (
              <EmptyState title={m.studentWork.list.doneEmpty} testID="homeworks-done-empty" />
            )
          ) : (
            <>
              {segment === 'active' ? overdueLine : null}
              <ListCard testID="homeworks-list">
                {shown.map((homework, index) => (
                  <View key={homework.id} ref={homework.id === overdue?.[0].id ? overdueRef : undefined}>
                    <HomeworkCard
                      homework={homework}
                      aiMode={aiMode}
                      nowMs={nowMs}
                      news={news.get(homework.id)}
                      onOpen={open}
                      lit={litIds.has(homework.id)}
                      divider={index < shown.length - 1}
                    />
                  </View>
                ))}
              </ListCard>
              {segment === 'done' ? moreDone : null}
            </>
          )
        ) : isLoadFailed(homeworks) ? (
          <LoadFailure query={homeworks} testID="homeworks-error" />
        ) : (
          <LoadingState variant="list" accessibilityLabel={m.common.a11y.loading} testID="homeworks-loading" />
        )}
      </Screen>
      {detail}
    </>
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
  moreInPanel: { marginHorizontal: t.space.card, marginVertical: t.space.sm },
}));

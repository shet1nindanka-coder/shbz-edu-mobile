import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { View, type ScrollViewInstance } from 'react-native';

import { HIGHLIGHT_FLASH_MS, errorText, qk, useApi } from '@/api';
import type { ParentCallStudentOverview, RecordCallResponse } from '@/api/types';
import { LoadFailure, isLoadFailed } from '@/components/load-failure';
import { useStableOrder } from '@/components/stable-list';
import { format, useI18n } from '@/i18n';
import { useAppNavigation, useRefetchOnFocus, useScreenFocused, type AppLink, type ScreenParams } from '@/navigation';
import { useCurrentUser, useHintsEnabled } from '@/providers';
import { ListToolbar } from '@/components/list-toolbar';
import { SectionTitleSwitch, ShellAppBar, screenTitle } from '@/screens/shell';
import {
  INITIAL_STUDENT_LIST,
  studentChips,
  studentFoundLabel,
  studentGroups,
  studentListEmpty,
  studentTriggerLabel,
  toStudentListQuery,
  withStudentChoice,
  withStudentQuery,
  withoutStudentChip,
  withoutStudentFilters,
  type StudentListState,
} from '@/screens/teacher/students/list-state';
import { usePullRefresh } from '@/services/query';
import { makeStyles, useTheme } from '@/theme';
import { Button, EmptyState, ListCard, LoadingState, Notice, Panel, Panels, Screen, useEventAnnouncement } from '@/ui';

import { CallRow } from './list/call-row';
import { CallJournalPanel } from './panels/call-journal-panel';
import { RecordCallPanel } from './panels/record-call-panel';
import { HistorySheet } from './sheets/history-sheet';
import { RecordCallSheet, type RecordCallTarget } from './sheets/record-call-sheet';

/** Route params of `calls.list` (docs/spec/00-unified-contract.md §3; `ScreenParams` in src/navigation/routes.ts). */
export type CallsListScreenProps = ScreenParams['calls.list'];

type ListNotice = { tone: 'error'; text: string };

/**
 * The longest the record form waits for the reloaded list after a saved call. The reload normally takes a
 * moment; a connection lost right after the save would leave the form spinning — the call is saved, so the
 * form lets go and the list catches up when it can.
 */
const REFRESH_WAIT_CAP_MS = 10_000;

const studentKey = (student: ParentCallStudentOverview) => student.studentId;

/** The one sheet that is open — the site's "only one panel in the whole list". */
type Overlay = { kind: 'record'; target: RecordCallTarget } | { kind: 'history'; studentId: string };

/**
 * `calls.list` (docs/spec/06-teacher-groups-calls-stats.md §1.4, 91-sync-teacher-students, 93-sync-teacher-
 * students §2.12; the site's `/teacher/calls`): who needs a parent call. Students are shared: both staff roles
 * open on «★ Избранные и занятия на неделе» (their own favorites ∪ students of the lessons they lead this week,
 * 94 R4) and find anyone else by search or on «Все ученики»; a TEACHER records calls, a DEVELOPER only reads.
 * The header title switches to the sibling page («Ученики · Звонки», «Аккаунты · Звонки»). The toolbar is the
 * platform's one search pattern (search as you type + «что показано»). The server sorts the rows (overdue →
 * due → ok) and counts the days in Moscow time; dates are shown in the device zone.
 *
 * Rows do not move under the teacher's finger (owner 09.12.2026, the site's `keepFirstSeenOrder`): a row keeps
 * the place it had when it first appeared — a saved call changes the row where it is — until the search, a
 * filter or the tab changes or the teacher leaves the screen (it loses focus). Pull-to-refresh keeps the order.
 *
 * The screen is its list (docs/design/glass-over-paper.md §1a): the site's summary sentence («Просрочено:
 * 1 · Пора позвонить: 2 · …») is not shown — the rows come sorted, the due ones carry a chip, and every
 * row says its state to a screen reader.
 *
 * Phone: one card of rows; a row opens a sheet — the record form with the earlier calls under it for a
 * teacher, the history alone for a developer. Tablet: the list is the left panel; the right one is the
 * form of the selected student (teacher) or the journal of the latest calls (developer). After «Сохранить»
 * the form spins until the reloaded list arrives, then the sheet closes on the row's new state.
 *
 * `studentId` comes from a `parent_call_due` notification: the list opens on «Все ученики» (the student may
 * be nobody's favorite), that row is scrolled to and flashed for `HIGHLIGHT_FLASH_MS`; nothing is opened,
 * and an id that is not in the list changes nothing.
 *
 * Call comments are personal data: they are shown in the history and in the developer's journal only —
 * never in a row — and never leave memory.
 */
export function CallsListScreen({ studentId }: CallsListScreenProps) {
  const styles = useStyles();
  const theme = useTheme();
  const api = useApi();
  const queryClient = useQueryClient();
  const navigation = useAppNavigation();
  const focused = useScreenFocused();
  const user = useCurrentUser();
  const { dict, m } = useI18n();
  const hintsOn = useHintsEnabled();
  const t = dict.planner.calls;
  const isDeveloper = user.role === 'DEVELOPER';
  const scrollRef = useRef<ScrollViewInstance>(null);

  const [listState, setListState] = useState<StudentListState>(INITIAL_STUDENT_LIST);
  const [notice, setNotice] = useState<ListNotice | null>(null);
  // A saved call is seen in its row; a screen reader hears it.
  const announceEvent = useEventAnnouncement();
  const [overlay, setOverlay] = useState<Overlay | null>(null);
  // Tablet: the student whose form the right panel shows; the first row until one is picked.
  const [pickedId, setPickedId] = useState<string | null>(null);
  // From a saved call until the list has reloaded: the row is about to change its state and place.
  const [settling, setSettling] = useState(false);
  const [flashId, setFlashId] = useState<string | null>(null);

  // A reminder points at one student, who may be nobody's favorite: without a chosen tab it opens «Все».
  const state = studentId && listState.scope === null ? { ...listState, scope: 'all' as const } : listState;
  // …and stays there after the highlight drops the parameter: the row must not vanish under the flash.
  const [seenStudentId, setSeenStudentId] = useState<string | undefined>(undefined);
  if (studentId !== seenStudentId) {
    setSeenStudentId(studentId);
    if (studentId && listState.scope === null) setListState({ ...listState, scope: 'all' });
  }
  // Calls keep their own order (by urgency): the sort and the portions of the students list are not sent.
  const { q, scope, activity, hw } = toStudentListQuery(state);
  const query = { q, scope, activity, hw };
  const overview = useQuery({
    queryKey: qk('calls', 'getParentCallsOverview', query),
    queryFn: () => api.calls.getParentCallsOverview(query),
    // The previous rows stay (dimmed) while the new selection loads, like the site's `.shbz-list-results`.
    placeholderData: keepPreviousData,
  });
  const data = overview.data;
  const switching = overview.isPlaceholderData;
  useRefetchOnFocus([overview]);

  // ── the order of first sight ───────────────────────────────────────────────────────────────────
  // A return to the screen is the site's new page load: it starts a fresh memory.
  const [visit, setVisit] = useState(0);
  const [wasFocused, setWasFocused] = useState(focused);
  if (focused !== wasFocused) {
    setWasFocused(focused);
    if (focused) setVisit((current) => current + 1);
  }
  // The site's remount key (`scope | q | activity | hw`). While a new selection loads, the rows on screen are
  // still the previous answer: they keep the key they were remembered under, so the new answer starts afresh.
  const requestKey = [visit, scope ?? '', q ?? '', activity ?? '', hw ?? ''].join('|');
  const [shownKey, setShownKey] = useState(requestKey);
  if (data !== undefined && !switching && shownKey !== requestKey) setShownKey(requestKey);
  const orderKey = switching ? shownKey : requestKey;
  const ordered = useStableOrder(data?.students ?? [], studentKey, orderKey);
  const students = data ? ordered : undefined;

  const canRecord = data?.canRecord === true;
  // Two panels need something to show in both: an empty list keeps the one-column empty state.
  const panels = theme.tablet && students !== undefined && students.length > 0;

  // ── where the rows are, for scrolling to one of them ───────────────────────────────────────────
  // Offsets inside the scrolled content: what stands above the card (the header and the notices on a
  // phone, the panel's head on a tablet), then the row inside the card.
  const layout = useRef({ header: 0, list: 0, rows: new Map<string, number>() });
  const noteRow = (id: string, y: number) => {
    layout.current.rows.set(id, y);
  };

  // ── highlight from a notification ──────────────────────────────────────────────────────────────
  // Which `studentId` has been dealt with; reset when the parameter goes away, so the same
  // notification can point at the row again. The tab is a tab root and stays mounted: when the user left
  // it during the flash, the parameter cannot be dropped from the background, so the id is marked as not
  // dealt with and the highlight runs again when the tab is in front again (a later tap on the same
  // notification lands here with unchanged params) — and then drops the parameter.
  const handledId = useRef<string | null>(null);
  const latest = useRef({ students, focused, navigation, rowHeight: theme.sizes.row });
  useEffect(() => {
    latest.current = { students, focused, navigation, rowHeight: theme.sizes.row };
  });

  const listed = data !== undefined;
  useEffect(() => {
    if (!studentId) {
      handledId.current = null;
      return;
    }
    if (!listed || !focused || handledId.current === studentId) return;
    // One frame later: the list has to lay its rows out before it can scroll to one of them.
    const timer = setTimeout(() => {
      handledId.current = studentId;
      if (!latest.current.students?.some((student) => student.studentId === studentId)) return;
      setFlashId(studentId);
      const { header, list, rows } = layout.current;
      const row = rows.get(studentId);
      // A row or two stay above the highlighted one, so it reads as a place in the list.
      if (row !== undefined) {
        scrollRef.current?.scrollTo({ y: Math.max(0, header + list + row - latest.current.rowHeight * 2), animated: true });
      }
    }, 50);
    return () => clearTimeout(timer);
  }, [studentId, listed, focused]);

  useEffect(() => {
    if (flashId === null) return;
    const timer = setTimeout(() => {
      setFlashId(null);
      // The site drops `?studentId=` from the address once the highlight is over; the tab does the same
      // while it is the screen in front (a replace from the background would switch tabs).
      if (latest.current.focused) latest.current.navigation.replace({ screen: 'calls.list' });
      else handledId.current = null;
    }, HIGHLIGHT_FLASH_MS);
    return () => clearTimeout(timer);
  }, [flashId]);

  // ── actions ────────────────────────────────────────────────────────────────────────────────────
  const { refreshing, refresh } = usePullRefresh([overview]);

  /** A banner is useless below the fold: bring the list back to its top with it. */
  const announce = (next: ListNotice) => {
    setNotice(next);
    scrollRef.current?.scrollTo({ y: 0, animated: true });
  };

  /** Resolves when the overview has been fetched again (or after `REFRESH_WAIT_CAP_MS`). */
  const reloadAfterChange = (): Promise<void> => {
    setSettling(true);
    // The overview, the teacher's home widget (counts) and the bell (a REACHED call marks the student's
    // reminders read). Parent calls have no realtime event: this is the only refresh (06 §5).
    void queryClient.invalidateQueries({ queryKey: qk('calls', 'getParentCallHistory') });
    void queryClient.invalidateQueries({ queryKey: qk('teacherStudents', 'getTeacherHome') });
    void queryClient.invalidateQueries({ queryKey: qk('shell', 'listNotifications') });
    const reloaded = queryClient.invalidateQueries({ queryKey: qk('calls', 'getParentCallsOverview') });
    let timer: ReturnType<typeof setTimeout> | undefined;
    const capped = new Promise<void>((resolve) => {
      timer = setTimeout(resolve, REFRESH_WAIT_CAP_MS);
    });
    return Promise.race([reloaded, capped]).finally(() => {
      clearTimeout(timer);
      setSettling(false);
    });
  };

  const onSaved = async (_response: RecordCallResponse, target: RecordCallTarget) => {
    // Tablet: the panel stays with the student of the call just recorded.
    if (panels) setPickedId(target.studentId);
    // The form spins until the list has the new state (the site's «форма ждёт свежих данных»): closing at
    // once would show the row's previous state for a moment.
    await reloadAfterChange();
    setOverlay((current) => (current?.kind === 'record' && current.target.studentId === target.studentId ? null : current));
    // The row changes where it stands — no banner and no scroll away from it; the ear hears it.
    announceEvent(m.calls.log.saved);
  };

  const onMissing = (message: string) => {
    setOverlay(null);
    announce({ tone: 'error', text: message });
    void reloadAfterChange();
  };

  const openRecord = (student: ParentCallStudentOverview) => {
    // The banner of the previous refusal would read as the result of this call.
    setNotice(null);
    if (panels) setPickedId(student.studentId);
    else setOverlay({ kind: 'record', target: { studentId: student.studentId, studentName: student.studentName } });
  };
  const openHistory = (student: ParentCallStudentOverview) => setOverlay({ kind: 'history', studentId: student.studentId });

  // The sheets follow the live row; a student that left the list closes the history.
  const liveRow = (id: string | null | undefined) => (id ? (students?.find((student) => student.studentId === id) ?? null) : null);
  const historyStudent = overlay?.kind === 'history' ? liveRow(overlay.studentId) : null;
  const recordTarget = overlay?.kind === 'record' ? overlay.target : null;
  // Tablet: a picked student that left the list gives the panel back to the first row.
  const selected = panels && canRecord ? (liveRow(pickedId) ?? students[0] ?? null) : null;

  // ── pieces ─────────────────────────────────────────────────────────────────────────────────────
  // The empty state leads to the students section; a developer has accounts instead.
  const studentsLink: AppLink = isDeveloper ? { screen: 'developer.accounts' } : { screen: 'teacher.students' };

  const notices = (
    <>
      {notice ? (
        <Notice
          tone={notice.tone}
          text={notice.text}
          onDismiss={() => setNotice(null)}
          dismissLabel={m.common.actions.close}
          testID="calls-notice"
        />
      ) : null}
      {/* Cached rows stay on screen when a refresh fails (offline): say so instead of replacing them. */}
      {overview.isError && data ? (
        <Notice tone="error" text={errorText(overview.error, m.common.errors.generic)} testID="calls-refresh-error" />
      ) : null}
    </>
  );

  const hasNotices = notice !== null || (overview.isError && data !== undefined);

  const rows = students?.map((student, index) => (
    <CallRow
      key={student.studentId}
      student={student}
      canRecord={canRecord}
      highlighted={flashId === student.studentId}
      selected={selected?.studentId === student.studentId}
      divider={index < students.length - 1}
      // A read-only viewer opens the history; there is nothing to open before the first call.
      onPress={canRecord ? openRecord : student.totalCalls > 0 ? openHistory : undefined}
      onLayout={noteRow}
    />
  ));

  const sheets = (
    <>
      {canRecord && !panels ? (
        <RecordCallSheet
          target={recordTarget}
          student={liveRow(recordTarget?.studentId)}
          settling={settling}
          onClose={() => setOverlay(null)}
          onSaved={onSaved}
          onMissing={onMissing}
        />
      ) : null}
      <HistorySheet student={historyStudent} onClose={() => setOverlay(null)} />
    </>
  );

  const header = <ShellAppBar titleNode={<SectionTitleSwitch active="calls.list" />} />;

  // ── the toolbar: search + «что показано» (the tabs, activity, homework) ───────────────────────────
  const bar = dict.students.toolbar;
  // Both roles have the tabs: a developer's «★» is his own favorites and lessons (94 R4).
  const scopeOptions = { scopes: true, favoritesLabel: dict.students.scope.favoritesWithLessons, sort: false };
  const resolvedScope = data?.scope ?? null;
  const groups = studentGroups(state, resolvedScope, data?.scopeCounts ?? null, dict.students, scopeOptions);
  const toolbar = (
    <ListToolbar
      search={{
        value: state.q,
        onChange: (q) => setListState((current) => withStudentQuery(current, q)),
        placeholder: dict.students.toolbar.searchPlaceholder,
        accessibilityLabel: dict.students.scope.searchAria,
        clearLabel: dict.students.scope.reset,
      }}
      triggerLabel={studentTriggerLabel(resolvedScope, dict.students, scopeOptions, screenTitle('calls.list', m.shell.tabs))}
      count={data ? data.counts.total : null}
      panelTitle={bar.panelTitle}
      groups={groups}
      onSelect={(key, value) => setListState(withStudentChoice(state, key, value))}
      chips={studentChips(groups)}
      onRemoveChip={(key) => setListState(withoutStudentChip(state, key))}
      onReset={() => setListState(withoutStudentFilters(state))}
      resetLabel={bar.resetAll}
      doneLabel={bar.done}
      removeChipLabel={bar.removeFilter}
      foundLabel={studentFoundLabel(state, data ? data.counts.total : null, dict.students)}
      testID="calls-toolbar"
    />
  );
  // An empty answer after a search, a filter or on the favorites tab is not «no students yet».
  const emptyText = studentListEmpty(state, resolvedScope, dict.students);

  if (panels) {
    return (
      <Screen testID="calls-list-screen" header={header} scroll={false} maxWidth="full">
        <Panels>
          <Panel edges weight={3} padded={false} scrollRef={scrollRef} refreshing={refreshing} onRefresh={refresh} testID="calls-list">
            <View style={styles.panelHead}>
              {hasNotices ? notices : null}
              {toolbar}
            </View>
            <View
              onLayout={(event) => {
                layout.current.header = 0;
                layout.current.list = event.nativeEvent.layout.y;
              }}
              style={switching ? styles.stale : null}
            >
              {rows}
            </View>
          </Panel>
          {selected ? (
            <RecordCallPanel weight={2} student={selected} settling={settling} onSaved={onSaved} onMissing={onMissing} />
          ) : (
            <CallJournalPanel weight={2} students={students} />
          )}
        </Panels>
        {sheets}
      </Screen>
    );
  }

  return (
    <Screen
      testID="calls-list-screen"
      header={
        <View
          onLayout={(event) => {
            layout.current.header = event.nativeEvent.layout.height;
          }}
        >
          {header}
        </View>
      }
      scrollRef={scrollRef}
      // A failed first load is retried by its own button; a pull has nothing to refresh before the data.
      onRefresh={data || isLoadFailed(overview) ? refresh : undefined}
      refreshing={refreshing}
    >
      {notices}
      {toolbar}
      {students ? (
        students.length === 0 && emptyText ? (
          <EmptyState
            variant="panel"
            title={emptyText.title}
            // The why of an empty list is a hint (design doc §1a): with hints off the title alone.
            hint={hintsOn ? (emptyText.hint ?? undefined) : undefined}
            action={
              state.activity || state.hw ? (
                <Button label={bar.resetAll} variant="outline" onPress={() => setListState(withoutStudentFilters(state))} testID="calls-empty-reset" />
              ) : undefined
            }
            testID="calls-no-matches"
          />
        ) : students.length === 0 ? (
          <EmptyState
            title={t.emptyTitle}
            action={
              navigation.canOpen(studentsLink) ? (
                <Button
                  label={screenTitle(studentsLink.screen, m.shell.tabs)}
                  accessibilityLabel={format(m.calls.empty.openSection, { section: screenTitle(studentsLink.screen, m.shell.tabs) })}
                  variant="outline"
                  rightIcon="forward"
                  onPress={() => navigation.open(studentsLink)}
                  testID="calls-empty-open"
                />
              ) : undefined
            }
            testID="calls-empty"
          />
        ) : (
          <View
            onLayout={(event) => {
              layout.current.list = event.nativeEvent.layout.y;
            }}
            style={switching ? styles.stale : null}
          >
            <ListCard testID="calls-list">{rows}</ListCard>
          </View>
        )
      ) : isLoadFailed(overview) ? (
        <LoadFailure query={overview} testID="calls-error" />
      ) : (
        <LoadingState variant="list" count={5} accessibilityLabel={m.common.a11y.loading} testID="calls-loading" />
      )}
      {sheets}
    </Screen>
  );
}

const useStyles = makeStyles((t) => ({
  panelHead: { gap: t.space.md, paddingHorizontal: t.space.card, paddingTop: t.space.sm, paddingBottom: t.space.xs },
  // The rows of the previous selection while the new one loads (the site's `.shbz-list-results`).
  stale: { opacity: 0.55 },
}));

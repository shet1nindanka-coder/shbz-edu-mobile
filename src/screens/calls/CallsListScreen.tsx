import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { View, type ScrollViewInstance } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { HIGHLIGHT_FLASH_MS, errorText, qk, useApi } from '@/api';
import type { ParentCallStudentOverview, ParentCallsQuery, RecordCallResponse } from '@/api/types';
import { useChosenRow } from '@/components/chosen-row';
import { useListPage } from '@/components/list-portions';
import { LoadFailure, isLoadFailed, refreshFailureOf } from '@/components/load-failure';
import { useSeenRows } from '@/components/stable-list';
import { factsOf } from '@/domain/keep-together';
import { PARENT_CALL_DUE_DAYS, PARENT_CALL_OVERDUE_DAYS } from '@/domain/parent-call-state';
import { format, useI18n } from '@/i18n';
import { useAppNavigation, useRefetchOnFocus, useScreenFocused, useSectionOpened, type AppLink, type ScreenParams } from '@/navigation';
import { Hint, useCurrentUser, useHintsEnabled } from '@/providers';
import { ListToolbar } from '@/components/list-toolbar';
import { SectionTitleSwitch, ShellAppBar, screenTitle } from '@/screens/shell';
import { unbrokenFacts } from '@/screens/teacher/facts-line';
import { ListFooter } from '@/screens/teacher/students/list-footer';
import {
  INITIAL_STUDENT_LIST,
  studentChips,
  studentFoundLabel,
  studentGroups,
  studentListEmpty,
  studentTriggerCount,
  studentTriggerLabel,
  toStudentListQuery,
  withMoreStudents,
  withStudentChoice,
  withStudentQuery,
  withoutStudentChip,
  withoutStudentFilters,
  type StudentListState,
} from '@/screens/teacher/students/list-state';
import { useLatched } from '@/screens/teacher/students/use-latched';
import { useTypedNameForgotten } from '@/screens/teacher/students/list-memory';
import { useOnLeave } from '@/screens/teacher/students/use-on-leave';
import { usePullRefresh } from '@/services/query';
import { makeStyles, useTheme } from '@/theme';
import { Button, EmptyState, FactLine, ListCard, LoadingState, Notice, Panel, Panels, Screen, Text, useEventAnnouncement } from '@/ui';

import { CallRow } from './list/call-row';
import { callNamesakes, callsSummaryLine } from './logic';
import { dropAskedCall, peekAskedCall } from './open-call';
import { CallHistoryPanel } from './panels/call-history-panel';
import { RecordCallPanel } from './panels/record-call-panel';
import { HistorySheet } from './sheets/history-sheet';
import { RecordCallSheet, type RecordCallTarget } from './sheets/record-call-sheet';
import { useRecordCall } from './sheets/use-record-call';
import { lostSaveArrived, type CallDraft } from './sheets/call-draft';
import { useCallDrafts, useCallDraftStore } from './sheets/use-call-drafts';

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
/** One array for «no answer yet»: the memory of the rows compares identities. */
const NO_ROWS: readonly ParentCallStudentOverview[] = [];

/** The one sheet that is open — the site's "only one panel in the whole list". */
type Overlay = { kind: 'record'; target: RecordCallTarget } | { kind: 'history'; studentId: string };

/**
 * `calls.list` (docs/spec/06-teacher-groups-calls-stats.md §1.4, 91-sync-teacher-students, 93-sync-teacher-
 * students §2.12; the site's `/teacher/calls`): who needs a parent call. Students are shared: both staff roles
 * open on «★ Избранные и занятия на неделе» (their own favorites ∪ students of the lessons they lead this week,
 * 94 R4) and find anyone else by search or on «Все ученики»; a TEACHER records calls, a DEVELOPER only reads.
 * The header title switches to the sibling page («Ученики · Звонки», «Аккаунты · Звонки»). The toolbar is the
 * platform's one search pattern (search as you type + «что показано»). The server sorts the rows (overdue →
 * due → ok), counts the days in Moscow time and sends the most urgent 30 of the whole selection
 * (95-sync-teacher-students §2.1); «Показать ещё» adds the next. Dates are shown in the device zone.
 *
 * Rows do not move under the teacher's finger (owner 09.12.2026, the site's `keepSeenRows`): a row keeps the place it
 * had when it first appeared and stays on the page even when the server's portion no longer holds it — the student who
 * was just called is not urgent any more — until the search, a filter or the tab changes or the teacher leaves the
 * screen (it loses focus). Pull-to-refresh keeps the rows. Only a deleted student leaves at once. Two students of one
 * name show their logins.
 *
 * The screen is its list (docs/design/glass-over-paper.md §1a): the rows come sorted, only the due ones carry a chip, and every
 * row says its state to a screen reader. While the list holds only a part of the selection, one muted line above the rows
 * says how many are overdue and due in all of it: «Просрочено: 2 · Пора позвонить: 3» (98 §3.7).
 *
 * Phone: one card of rows; a row opens a sheet — the record form with the earlier calls under it for a
 * teacher, the history alone for a developer (of a student nobody has called yet too: in one list every row answers a
 * tap, 99 §6.1). The window may become narrow while a call is being written (a split iPad): the form is one, and goes from the panel into the
 * sheet and back with everything in it; a student the panel had opened by itself is not brought along. Tablet: the list is the left panel; the right one is about the
 * selected student — the form with the history (teacher) or the history alone (developer). After «Сохранить» the
 * form spins until the reloaded list arrives, then the sheet closes on the row's new state.
 *
 * Two links come from the notifications of parent calls. `scope: 'all'` — the developer's summary «Пора позвонить: 27
 * учеников»: the list opens on «Все ученики», the most urgent on top. `studentId` — a reminder about one student: the
 * same tab (he may be nobody's favorite), his row — sent by the server however little urgent he is — is scrolled to and
 * flashed for `HIGHLIGHT_FLASH_MS`; nothing is opened, and an id that is not in the list changes nothing. Each is a
 * new address, so it starts a new list, and the parameter is dropped once it has been used: a second tap works again.
 * «Звонок родителям» of a student's card is the second link with «open him» laid beside it (`askCall`), and so says the calls row of the
 * overview that whoever is due comes first: the page stays mounted with the student picked there last.
 *
 * Call comments are personal data: they are shown in the history only — never in a row — and never leave memory.
 */
export function CallsListScreen({ studentId, scope: linkedScope }: CallsListScreenProps) {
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
  const reducedMotion = useReducedMotion();

  const [state, setState] = useState<StudentListState>(INITIAL_STUDENT_LIST);
  // The section opened from another one: the name typed here or on «Ученики» is done with.
  useSectionOpened('calls.list', () => setState((current) => withStudentQuery(current, '')));
  useTypedNameForgotten();
  const [notice, setNotice] = useState<ListNotice | null>(null);
  // A saved call is seen in its row; a screen reader hears it.
  const announceEvent = useEventAnnouncement();
  const [overlay, setOverlay] = useState<Overlay | null>(null);
  // The student opened last. Tablet: the right panel is about him; the first row until one is picked.
  const [pickedId, setPickedId] = useState<string | null>(null);
  // … and the teacher has not closed him since: in a window that becomes narrow he is in the sheet.
  const [opened, setOpened] = useState(false);
  // Closed over a call that is typed and not saved: his form opens by itself again only when something more has been typed in it.
  const [closed, setClosed] = useState<{ id: string; draft: CallDraft | undefined } | null>(null);
  // In the other window his row stands elsewhere: it comes into sight with him.
  const chosen = useChosenRow(pickedId, scrollRef, scrollRef);
  // Which press has opened his form (`RecordCallTarget`).
  const [opening, setOpening] = useState(0);
  // From a saved call until the list has reloaded: the row is about to change its state and place.
  const [settling, setSettling] = useState(false);
  const [flashId, setFlashId] = useState<string | null>(null);
  // Typed about a call and not saved: the row says so.
  const drafts = useCallDrafts();

  // A link of a notification is a new address of the site: «Все ученики», without the search and the filters the
  // screen was left with — and it stays so after the parameter is dropped: the row must not vanish under the flash.
  const link = studentId ?? linkedScope;
  const [seenLink, setSeenLink] = useState<string | undefined>(undefined);
  if (link !== seenLink) {
    setSeenLink(link);
    if (link !== undefined) setState({ ...INITIAL_STUDENT_LIST, scope: 'all' });
  }

  // Calls keep their own order (by urgency): the sort of the students list is not sent.
  const { q, scope, activity, hw, show } = toStudentListQuery(state);
  const query: ParentCallsQuery = { q, scope, activity, hw, show, studentId };
  const overview = useQuery({
    queryKey: qk('calls', 'getParentCallsOverview', query),
    queryFn: () => api.calls.getParentCallsOverview(query),
    // The previous rows stay while the new selection loads (dimmed), or the next portion of the same one (as they are).
    placeholderData: keepPreviousData,
  });
  useRefetchOnFocus([overview]);

  // ── the rows seen ──────────────────────────────────────────────────────────────────────────────
  // A return to the screen is the site's new page load: it starts a fresh memory.
  const [visit, setVisit] = useState(0);
  const [wasFocused, setWasFocused] = useState(focused);
  if (focused !== wasFocused) {
    setWasFocused(focused);
    if (focused) setVisit((current) => current + 1);
  }
  // The site's remount key (`scope | q | activity | hw`): a larger portion and the student of a link are the same list.
  const list = useListPage(overview, [visit, scope ?? '', q ?? '', activity ?? '', hw ?? ''].join('|'));
  const { page: data, switching } = list;
  // With the scope the server has answered with: for a teacher without favorites that is «все», and with her first student the same question gets
  // «★ и занятия» — the rows of everybody stood on under it, and the new student was past the edge (Ольга, round 8).
  const { rows: seen, put, drop } = useSeenRows(data?.students ?? NO_ROWS, studentKey, `${list.question}|${data?.scope ?? ''}`);
  const students = data ? seen : undefined;
  const namesakes = callNamesakes(seen);
  const loginOf = (student: ParentCallStudentOverview | null) => (student && namesakes.has(student.studentId) ? student.studentLogin : null);

  const canRecord = data?.canRecord === true;
  const panels = theme.tablet;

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

  // The answer to this very link: the rows that stand in for it while it loads may not hold the student.
  const listed = overview.data !== undefined && !overview.isPlaceholderData;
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
        scrollRef.current?.scrollTo({ y: Math.max(0, header + list + row - latest.current.rowHeight * 2), animated: !reducedMotion });
      }
    }, 50);
    return () => clearTimeout(timer);
  }, [studentId, listed, focused, reducedMotion]);

  useEffect(() => {
    if (flashId === null) return;
    const timer = setTimeout(() => {
      setFlashId(null);
      // The site drops `?studentId=` from the address once the highlight is over; the tab does the same while it is
      // the screen in front (from the background it would switch tabs). `open`, not `replace`: the page of the tab in
      // front only gets other params, a replaced one would be mounted anew — back on the favorites.
      if (latest.current.focused) latest.current.navigation.open({ screen: 'calls.list' });
      else handledId.current = null;
    }, HIGHLIGHT_FLASH_MS);
    return () => clearTimeout(timer);
  }, [flashId]);

  // ── the summary of a notification: «Все ученики» from the top ───────────────────────────────────
  // The scope is already applied (above); like `studentId`, it leaves the address while the tab is in front.
  useEffect(() => {
    if (linkedScope === undefined || studentId || !focused) return;
    scrollRef.current?.scrollTo({ y: 0, animated: false });
    const timer = setTimeout(() => latest.current.navigation.open({ screen: 'calls.list' }), 50);
    return () => clearTimeout(timer);
  }, [linkedScope, studentId, focused]);

  // ── actions ────────────────────────────────────────────────────────────────────────────────────
  const { refreshing, refresh } = usePullRefresh([overview]);

  /** A banner is useless below the fold: bring the list back to its top with it. */
  const announce = (next: ListNotice) => {
    setNotice(next);
    scrollRef.current?.scrollTo({ y: 0, animated: !reducedMotion });
  };

  // Read or not, it is about a call pressed before the teacher went elsewhere.
  useOnLeave(() => setNotice(null));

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

  const onSaved = async (response: RecordCallResponse, target: RecordCallTarget) => {
    // The fresh row of the student: the portion that is read again may no longer hold him.
    if (response.student) put(response.student);
    // Tablet: the panel stays with the student of the call just recorded.
    if (panels) setPickedId(target.studentId);
    else setOpened(false);
    // The form spins until the list has the new state (the site's «форма ждёт свежих данных»): closing at
    // once would show the row's previous state for a moment.
    await reloadAfterChange();
    setOverlay((current) => (current?.kind === 'record' && current.target.studentId === target.studentId ? null : current));
    // The row changes where it stands — no banner and no scroll away from it; the ear hears it.
    announceEvent(m.calls.log.saved);
  };

  /** The journal has the call whose answer was lost: the same end as after a saved one. */
  const onArrived = (target: RecordCallTarget) => {
    if (!panels) setOpened(false);
    setOverlay((current) => (current?.kind === 'record' && current.target.studentId === target.studentId ? null : current));
    void queryClient.invalidateQueries({ queryKey: qk('teacherStudents', 'getTeacherHome') });
    void queryClient.invalidateQueries({ queryKey: qk('shell', 'listNotifications') });
    announceEvent(m.calls.log.saved);
  };
  const readAgain = () => {
    void queryClient.invalidateQueries({ queryKey: qk('calls', 'getParentCallHistory') });
    void overview.refetch();
  };
  // The journal has a call that was sent without an answer from a form that is closed by now: his row must not go on saying it is not logged.
  const settled = (students ?? []).filter((student) => {
    const draft = drafts[student.studentId];
    return draft !== undefined && lostSaveArrived(draft, student, user.name);
  });
  const settledKey = settled.map((student) => student.studentId).join(' ');
  const { forget } = useCallDraftStore();
  useEffect(() => {
    if (settledKey !== '') settledKey.split(' ').forEach(forget);
  }, [settledKey, forget]);

  const onMissing = (message: string, target: RecordCallTarget) => {
    closeSheet();
    // Shown rows are kept, but this student no longer exists.
    drop(target.studentId);
    announce({ tone: 'error', text: message });
    void reloadAfterChange();
  };

  function openRecord(student: ParentCallStudentOverview) {
    // The banner of the previous refusal would read as the result of this call.
    setNotice(null);
    openStudent(student);
  }
  /** What stands beside the list on a tablet is a sheet over it in a narrow window. */
  const overlayOf = ({ studentId: id, studentName }: ParentCallStudentOverview, press: number): Overlay =>
    canRecord ? { kind: 'record', target: { studentId: id, studentName, opening: press } } : { kind: 'history', studentId: id };
  const openStudent = (student: ParentCallStudentOverview) => {
    // The student whose form stands in the panel already: it goes on.
    const press = student.studentId === selected?.studentId ? opening : opening + 1;
    setOpening(press);
    setPickedId(student.studentId);
    setOpened(true);
    setClosed(null);
    if (!panels) setOverlay(overlayOf(student, press));
  };
  const closeSheet = () => {
    if (pickedId !== null) setClosed({ id: pickedId, draft: drafts[pickedId] });
    setOpened(false);
    setOverlay(null);
  };

  // The sheets follow the live row; a student that left the list closes the history.
  const liveRow = (id: string | null | undefined) => (id ? (students?.find((student) => student.studentId === id) ?? null) : null);
  const historyStudent = overlay?.kind === 'history' ? liveRow(overlay.studentId) : null;
  const recordTarget = overlay?.kind === 'record' ? overlay.target : null;
  const recordStudent = liveRow(recordTarget?.studentId);
  // What another page has sent the teacher here for (`askCall`): from the overview — whoever is due, at the top of the list the overview
  // counts over; from a card — the form of its student, once the answer to that link is here.
  const arrive = useRef<{ urgent: () => void; student: (id: string) => void }>({ urgent: () => undefined, student: () => undefined });
  useEffect(() => {
    arrive.current = {
      urgent: () => {
        setState(INITIAL_STUDENT_LIST);
        // Only a call that is typed and not saved keeps its student.
        if (pickedId === null || !(pickedId in drafts)) {
          setPickedId(null);
          setOpened(false);
        }
        scrollRef.current?.scrollTo({ y: 0, animated: false });
      },
      student: (id) => {
        const student = students?.find((row) => row.studentId === id);
        if (student) openRecord(student);
      },
    };
  });
  useEffect(() => {
    const asked = focused ? peekAskedCall() : null;
    if (asked?.kind === 'urgent') {
      dropAskedCall();
      arrive.current.urgent();
    } else if (asked?.kind === 'student' && asked.studentId === studentId && listed) {
      dropAskedCall();
      arrive.current.student(asked.studentId);
    }
  }, [focused, studentId, listed]);

  // Tablet: a picked student that left the list gives the panel back to the first row.
  const inPanel = liveRow(pickedId) ?? students?.[0] ?? null;
  const selected = panels ? inPanel : null;
  // What the second panel shows. A search that finds nobody leaves the student who was there: the panel would vanish and
  // the search field stretch over the whole window while it is typed in.
  const lastSelected = useLatched(selected);
  // An empty answer after a search, a filter or on the favorites tab is not «no students yet».
  const emptyText = studentListEmpty(state, data?.scope ?? null, dict.students);
  const beside = selected ?? (emptyText ? lastSelected : null);

  // One form for the panel and the sheet.
  const target = !canRecord ? null : !panels ? recordTarget : beside ? { studentId: beside.studentId, studentName: beside.studentName, opening } : null;
  const form = useRecordCall({ target, student: panels ? beside : recordStudent, onSaved, onArrived, readAgain, onMissing, clearOnSaved: panels });

  // The window became narrow or wide.
  const [wasPanels, setWasPanels] = useState(panels);
  if (panels !== wasPanels) {
    setWasPanels(panels);
    const draft = inPanel && canRecord ? drafts[inPanel.studentId] : undefined;
    const typed = draft !== undefined && !(closed?.id === inPanel?.studentId && closed?.draft === draft);
    const byHand = inPanel !== null && ((opened && inPanel.studentId === pickedId) || typed);
    setOverlay(!panels && byHand ? overlayOf(inPanel, opening) : null);
    if (!panels && byHand) {
      setPickedId(inPanel.studentId);
      setOpened(true);
    }
  }

  // ── pieces ─────────────────────────────────────────────────────────────────────────────────────
  // The empty state leads to the students section; a developer has accounts instead.
  const studentsLink: AppLink = isDeveloper ? { screen: 'developer.accounts' } : { screen: 'teacher.students' };

  // Rows stay on the screen when a refresh fails: say so instead of replacing them — unless it is only the connection.
  const refreshFailure = data ? refreshFailureOf(overview) : null;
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
      {refreshFailure && !list.growFailure ? (
        <Notice tone="error" text={errorText(refreshFailure.error, m.common.errors.generic)} testID="calls-refresh-error" />
      ) : null}
    </>
  );

  const hasNotices = notice !== null || (refreshFailure !== null && !list.growFailure);

  const rows = students?.map((student, index) => (
    <CallRow
      key={student.studentId}
      student={student}
      canRecord={canRecord}
      highlighted={flashId === student.studentId}
      namesake={namesakes.has(student.studentId)}
      // The panel beside the list shows the form itself.
      unsaved={student.studentId in drafts && student.studentId !== selected?.studentId}
      selected={selected?.studentId === student.studentId}
      divider={index < students.length - 1}
      // A read-only viewer opens the history; before the first call the sheet and the panel say so.
      onPress={canRecord ? openRecord : openStudent}
      onLayout={noteRow}
      rowRef={chosen.rowId === student.studentId ? chosen.rowRef : undefined}
    />
  ));

  const more =
    data && students ? (
      <ListFooter
        shown={students.length}
        total={data.counts.total}
        nextShow={data.nextShow}
        // Not while the list is only asked again without the student of a link.
        loading={list.growing && state.show === data.nextShow}
        failure={list.growFailure}
        onMore={() => {
          if (list.growFailure) void overview.refetch();
          else setState((current) => withMoreStudents(current, data.nextShow));
        }}
        testID="calls"
      />
    ) : null;
  // When a row becomes «пора» was written nowhere.
  const footer = (
    <>
      {more}
      <Hint>
        <Text variant="small" color="textMuted" style={panels ? styles.rule : null} testID="calls-rule">
          {format(t.hint, { due: PARENT_CALL_DUE_DAYS, overdue: PARENT_CALL_OVERDUE_DAYS })}
        </Text>
      </Hint>
    </>
  );

  const sheets = (
    <>
      {canRecord && !panels ? (
        <RecordCallSheet
          target={recordTarget}
          form={form}
          student={recordStudent}
          login={loginOf(recordStudent)}
          settling={settling}
          onClose={closeSheet}
        />
      ) : null}
      <HistorySheet student={historyStudent} login={loginOf(historyStudent)} onClose={closeSheet} />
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
        onChange: (q) => setState((current) => withStudentQuery(current, q)),
        placeholder: dict.students.toolbar.searchPlaceholder,
        accessibilityLabel: dict.students.scope.searchAria,
        clearLabel: dict.students.scope.reset,
      }}
      triggerLabel={studentTriggerLabel(resolvedScope, dict.students, scopeOptions, screenTitle('calls.list', m.shell.tabs))}
      // «Избранные и занятия на неделе» fits the button on no screen.
      triggerShort={resolvedScope === 'favorites' ? m.calls.scopeShort : undefined}
      count={studentTriggerCount(state, resolvedScope, data?.scopeCounts ?? null)}
      panelTitle={bar.panelTitle}
      groups={groups}
      onSelect={(key, value) => setState(withStudentChoice(state, key, value))}
      chips={studentChips(groups, data?.counts.total ?? null)}
      onRemoveChip={(key) => setState(withoutStudentChip(state, key))}
      onReset={() => setState(withoutStudentFilters(state))}
      resetLabel={bar.resetAll}
      doneLabel={bar.done}
      removeChipLabel={bar.removeFilter}
      foundLabel={studentFoundLabel(state, data ? data.counts.total : null, dict.students)}
      testID="calls-toolbar"
    />
  );

  // Loading, a failure and an empty answer stand under the toolbar, on a tablet inside the panel of the list: the header
  // and the field stay where they are while the answer comes.
  const placeholder = students ? (
    emptyText ? (
      <EmptyState
        variant={panels ? 'plain' : 'panel'}
        title={emptyText.title}
        // The why of an empty list is a hint (design doc §1a): with hints off the title alone.
        hint={hintsOn ? (emptyText.hint ?? undefined) : undefined}
        action={
          state.activity || state.hw ? (
            <Button label={bar.resetAll} variant="outline" onPress={() => setState(withoutStudentFilters(state))} testID="calls-empty-reset" />
          ) : undefined
        }
        testID="calls-no-matches"
      />
    ) : (
      <EmptyState
        variant={panels ? 'plain' : 'panel'}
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
    )
  ) : isLoadFailed(overview) ? (
    <LoadFailure query={overview} testID="calls-error" />
  ) : (
    <LoadingState variant="list" count={5} accessibilityLabel={m.common.a11y.loading} testID="calls-loading" />
  );
  const filled = students !== undefined && students.length > 0;
  const summaryLine = data && filled ? callsSummaryLine(data.counts, students.length, t) : null;
  // A line of information, not a heading (98 §3.2): dimmed together with the rows it is about.
  const summary = summaryLine ? (
    <FactLine
      facts={factsOf(unbrokenFacts(summaryLine))}
      accessibilityLabel={summaryLine}
      style={[styles.summary, switching ? styles.stale : null]}
      testID="calls-summary"
    />
  ) : null;

  return (
    <>
      {panels ? (
        <Screen testID="calls-list-screen" header={header} scroll={false} maxWidth="full">
          <Panels>
            <Panel edges weight={3} padded={false} scrollRef={scrollRef} refreshing={refreshing} onRefresh={refresh} testID="calls-list">
              <View style={styles.panelHead}>
                {hasNotices ? notices : null}
                {toolbar}
                {summary}
              </View>
              {filled ? (
                <>
                  <View
                    onLayout={(event) => {
                      layout.current.header = 0;
                      layout.current.list = event.nativeEvent.layout.y;
                    }}
                    style={switching ? styles.stale : null}
                  >
                    {rows}
                  </View>
                  {footer}
                </>
              ) : (
                <View style={styles.panelBody}>{placeholder}</View>
              )}
            </Panel>
            {beside && canRecord ? (
              <RecordCallPanel weight={2} student={beside} form={form} login={loginOf(beside)} settling={settling} />
            ) : beside ? (
              <CallHistoryPanel weight={2} student={beside} login={loginOf(beside)} />
            ) : students || isLoadFailed(overview) ? null : (
              // The place of the record form while the list loads: the first panel does not shrink when it arrives.
              <Panel weight={2}>
                <LoadingState variant="list" count={3} accessibilityLabel={m.common.a11y.loading} />
              </Panel>
            )}
          </Panels>
        </Screen>
      ) : (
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
          {filled ? (
            <>
              {summary}
              <View
                onLayout={(event) => {
                  layout.current.list = event.nativeEvent.layout.y;
                }}
                style={switching ? styles.stale : null}
              >
                <ListCard testID="calls-list">{rows}</ListCard>
              </View>
              {footer}
            </>
          ) : (
            placeholder
          )}
        </Screen>
      )}
      {sheets}
    </>
  );
}

const useStyles = makeStyles((t) => ({
  panelHead: { gap: t.space.md, paddingHorizontal: t.space.card, paddingTop: t.space.lg, paddingBottom: t.space.xs },
  panelBody: { paddingHorizontal: t.space.card, paddingTop: t.space.md },
  // On a phone it stands on the page, a little inside the card's edge; in a tablet's panel on the edge of the field over it.
  summary: { paddingHorizontal: t.tablet ? 0 : t.space.xxs },
  rule: { paddingHorizontal: t.space.card, paddingVertical: t.space.md },
  // The rows of the previous selection while the new one loads (the site's `.shbz-list-results`).
  stale: { opacity: 0.55 },
}));

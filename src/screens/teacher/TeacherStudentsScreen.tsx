import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { View, type ScrollViewInstance } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { errorText, isNetworkError, qk, useApi } from '@/api';
import type { TeacherStudentRow } from '@/api/types';
import { useChosenRow } from '@/components/chosen-row';
import { ConsentCounterRow } from '@/components/consent-counter';
import { useListPage } from '@/components/list-portions';
import { LoadFailure, loadFailureOf, refreshFailureOf } from '@/components/load-failure';
import { UndoToast } from '@/components/undo-toast';
import { format, useI18n } from '@/i18n';
import { useAppNavigation, useRefetchOnFocus, useScreenFocused, useTabAgain } from '@/navigation';
import { useHintsEnabled } from '@/providers';
import { ListToolbar } from '@/components/list-toolbar';
import { useOpenCall } from '@/screens/calls/use-open-call';
import { DeletedLessonToast } from '@/screens/planner/shared/deleted-lesson';
import { SectionTitleSwitch, ShellAppBar, screenTitle } from '@/screens/shell';
import { useNowTick } from '@/services/clock';
import { usePullRefresh } from '@/services/query';
import { makeStyles, useTheme } from '@/theme';
import { Button, EmptyState, ListCard, LoadingState, Notice, Panel, Panels, Screen } from '@/ui';

import { CreateStudentSheet } from './students/create-student-sheet';
import { CredentialsSheet, type CreatedCredentials } from './students/credentials-sheet';
import { invalidateStudents } from './students/invalidate-students';
import { askedOf, namesakesOf } from './students/asked-fact';
import { ListFooter } from './students/list-footer';
import { useStudentListState, useTypedNameForgotten } from './students/list-memory';
import {
  INITIAL_STUDENT_LIST,
  studentChips,
  studentFoundLabel,
  studentGroups,
  studentListEmpty,
  studentTriggerLabel,
  toStudentListQuery,
  withFirstStar,
  withMoreStudents,
  withStudentQuery,
  withoutStudentChip,
  studentTriggerCount,
  withoutStudentFilters,
} from './students/list-state';
import { OpenStudent } from './students/open-student';
import { ResetPasswordSheet } from './students/reset-password-sheet';
import { StudentActionsSheet, type StudentActionsTarget } from './students/student-actions-sheet';
import { StudentRow } from './students/student-row';
import { StudentSummary, StudentSummaryHead } from './students/student-summary';
import { withNamedFavorites } from './students/unstarred';
import { useHeldCredentials } from './students/use-held-credentials';
import { useLatched } from './students/use-latched';
import { useOnLeave } from './students/use-on-leave';
import { useOtherTeachers } from './students/use-other-teachers';
import { useStarRefusal, type StarPress, type StarRefusal } from './students/use-star-refusal';
import { useUnstarred } from './students/use-unstarred';

/** `open` — the student it is about: «Открыть» leads to his card. */
type ListNotice = { tone: 'success' | 'error'; text: string; open?: { id: string; name: string } };

type StudentTarget = { id: string; name: string; login: string };

/** The one sheet or dialog that is open; two modals are never on screen together. */
type Overlay =
  | { kind: 'create' }
  | { kind: 'actions'; student: StudentActionsTarget }
  | { kind: 'credentials'; credentials: CreatedCredentials }
  | { kind: 'reset'; student: StudentTarget };

/** Lets the banner be laid out, and the sheet that produced it start closing, before the page moves. */
const NOTICE_SCROLL_DELAY_MS = 200;

/**
 * `teacher.students` (the site's `/teacher/students`, 27.11 – 30.11.2026): students are shared by the whole
 * platform; the list is scaled by the teacher's favorites. The header title switches to «Звонки»; under it
 * the platform's one search pattern — search as you type and the «что показано» sheet with the tabs
 * («★ Избранные» / «Все ученики»), activity, homework and the order, every choice that differs from the
 * default as a removable chip. The list opens on the favorites (everyone when there are none, and it
 * stays so after the first star: `withFirstStar`); a search looks at every student. Rows come in portions of 30 with
 * «Показать ещё».
 *
 * What was chosen stays while the teacher goes over to «Звонки»; the tab chosen by hand also over a restart (`useStudentListState`).
 *
 * Under the toolbar «Родители ответили: 5 из 9» leads to «Согласия родителей» (`ConsentCounterRow`) until everybody has answered.
 *
 * A row: the avatar, the name, one fact under it — what a filter was asked for, if one is on; the login for one of two namesakes; a
 * lesson with another teacher says so (`useOtherTeachers`) — and the star. A star taken off on the
 * favorites leaves the row in its place and offers «Вернуть» (`useUnstarred`). A phone row opens the student's
 * card on «Об ученике»; a tablet shows the list on the left, its toolbar on top of the same panel — as on the twin page
 * «Звонки», so the field stands still when the title switches between them — and the selected student's summary on the
 * right, with «Выдать ДЗ», the login and the password reset behind its "⋯"; a press on the row that is selected already opens his card.
 * Whoever was opened last is the one in the panel, also when the window has grown since, and in a window that became narrow his row
 * stays marked (`useChosenRow`). Deleting a student is the developer's.
 */
export function TeacherStudentsScreen() {
  const styles = useStyles();
  const theme = useTheme();
  const api = useApi();
  const queryClient = useQueryClient();
  const { dict, m } = useI18n();
  const hintsOn = useHintsEnabled();
  const t = dict.students.list;
  const bar = dict.students.toolbar;
  const mt = m.teacher.students;
  const navigation = useAppNavigation();
  const openCall = useOpenCall();
  const scrollRef = useRef<ScrollViewInstance>(null);
  // «занимался вчера» of the rows; a minute is as fine as they show.
  const now = useNowTick(60_000);

  const { state, setState, choose } = useStudentListState();
  // «ученики» of the dock, pressed on this very page: the list from the beginning.
  useTabAgain(() => setState(INITIAL_STUDENT_LIST));
  useTypedNameForgotten();
  const [notice, setNotice] = useState<ListNotice | null>(null);
  const { waiting, hold, release } = useHeldCredentials();
  // A password not yet confirmed with «Готово» comes back when the list is opened again, or comes to the front; confirmed on the card of
  // the student, it is gone from here as well.
  const [overlay, setOverlay] = useState<Overlay | null>(waiting ? { kind: 'credentials', credentials: waiting } : null);
  const focused = useScreenFocused();
  const [wasFocused, setWasFocused] = useState(focused);
  if (focused !== wasFocused) {
    setWasFocused(focused);
    if (focused && overlay === null && waiting) setOverlay({ kind: 'credentials', credentials: waiting });
  }
  if (overlay?.kind === 'credentials' && waiting === null) setOverlay(null);
  // The sheet to open once the current one has finished closing.
  const queued = useRef<Overlay | null>(null);
  // The student opened last: the tablet's second panel shows him; null = the first of the list.
  const [pickedId, setPickedId] = useState<string | null>(null);
  const panelRef = useRef<ScrollViewInstance>(null);
  const chosen = useChosenRow(pickedId, scrollRef, panelRef);
  // Stars toggled but not yet confirmed: the row shows the new state at once (the site's `useOptimistic`).
  const [starred, setStarred] = useState<ReadonlyMap<string, boolean>>(new Map());

  const query = toStudentListQuery(state);
  const students = useQuery({
    queryKey: qk('teacherStudents', 'listStudents', query),
    queryFn: () => api.teacherStudents.listStudents(query),
    // The previous rows stay (dimmed) while the new selection loads, like the site's `.shbz-list-results`.
    placeholderData: keepPreviousData,
  });
  // The list without the size of its portion: «Показать ещё» does not dim or drop the rows already on the screen. The tab is the
  // one shown, named or not: naming it (the first star) asks for the same list, and the rows do not blink.
  const portion = useListPage(students, [query.scope ?? students.data?.scope ?? '', query.q ?? '', query.activity ?? '', query.hw ?? '', query.sort ?? ''].join('|'));
  const { page, switching } = portion;
  const unstarred = useUnstarred<TeacherStudentRow>([page?.scope ?? '', state.q.trim(), state.activity ?? '', state.hw ?? '', state.sort].join('|'));
  const list = (page ? unstarred.withKept(page.students) : undefined)?.map((student) => {
    const favorite = starred.get(student.id);
    return favorite === undefined ? student : { ...student, favorite };
  });
  // Two students of one name are told apart by the login only.
  const namesakes = namesakesOf(list ?? []);
  const withOther = useOtherTeachers(list, now);
  useRefetchOnFocus([students]);
  const studentsFailure = loadFailureOf(students);

  const refused = useStarRefusal();
  // Read or not, a banner is about something pressed before the teacher went elsewhere.
  useOnLeave(() => setNotice(null));

  const { refreshing, refresh: reread } = usePullRefresh([students]);
  const refresh = () => {
    unstarred.clear();
    reread();
  };

  const announce = (next: ListNotice) => setNotice(next);
  // A banner is useless below the fold: every new one brings the page back to its top.
  const reducedMotion = useReducedMotion();
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => scrollRef.current?.scrollTo({ y: 0, animated: !reducedMotion }), NOTICE_SCROLL_DELAY_MS);
    return () => clearTimeout(timer);
  }, [notice, reducedMotion]);

  const favorite = useMutation({
    mutationFn: (input: StarPress) => api.teacherStudents.setStudentFavorite(input.id, input.favorite),
    onMutate: (input) => {
      refused.clear();
      setStarred((current) => new Map(current).set(input.id, input.favorite));
    },
    onError: (error, input) => {
      unstarred.forget(input.id);
      setStarred((current) => {
        const next = new Map(current);
        next.delete(input.id);
        return next;
      });
      refused.note(input, error);
      // Perhaps only the answer was lost: the list shows the star as it is.
      if (isNetworkError(error)) invalidateStudents(queryClient);
    },
    onSuccess: (_result, input) => {
      // The favorites tab, its count, the home and the calls follow the star.
      invalidateStudents(queryClient);
      void queryClient.invalidateQueries({ queryKey: qk('teacherStudents', 'listStudents') }).finally(() =>
        setStarred((current) => {
          const next = new Map(current);
          next.delete(input.id);
          return next;
        }),
      );
    },
  });

  const toggleFavorite = (row: TeacherStudentRow) => {
    const scope = page?.scope ?? null;
    if (!row.favorite) {
      unstarred.forget(row.id);
      const favorites = page?.counts.favorites;
      if (scope !== 'favorites') setState((current) => withFirstStar(current, favorites));
    } else if (scope === 'favorites' && list) {
      unstarred.takeOff(row, list.findIndex((student) => student.id === row.id));
      setState((current) => withNamedFavorites(current, scope));
    }
    favorite.mutate({ id: row.id, name: row.name, favorite: !row.favorite });
  };

  // The star is as it was asked for after all (the list was read again): nothing has failed.
  const starRefusal = refused.refusal && list?.find((row) => row.id === refused.refusal?.id)?.favorite !== refused.refusal.favorite ? refused.refusal : null;
  const retryStar = ({ id, name, favorite: wanted }: StarRefusal) => {
    const row = list?.find((student) => student.id === id);
    if (row) toggleFavorite(row);
    else favorite.mutate({ id, name, favorite: wanted });
  };

  const closeOverlay = () => {
    queued.current = null;
    setOverlay(null);
  };

  /** The login and the password to pass on: they wait for «Готово». */
  const showCredentials = (credentials: CreatedCredentials) => {
    hold(credentials);
    switchOverlay({ kind: 'credentials', credentials });
  };

  /** Closes the open sheet and opens `next` after its exit animation. */
  const switchOverlay = (next: Overlay) => {
    queued.current = next;
    setOverlay(null);
  };

  const openQueued = () => {
    const next = queued.current;
    queued.current = null;
    if (next) setOverlay(next);
  };

  const openStudent = (student: { id: string }) => navigation.open({ screen: 'teacher.student.about', studentId: student.id });

  const onAssign = (student: StudentActionsTarget) => {
    closeOverlay();
    navigation.open({ screen: 'teacher.student.assign', studentId: student.id });
  };
  const onCall = (student: StudentActionsTarget) => {
    closeOverlay();
    openCall(student.id);
  };
  const onResetPassword = (student: StudentActionsTarget) => {
    // The banner of the previous action would read as the result of this one.
    setNotice(null);
    switchOverlay({
      kind: 'reset',
      student: { id: student.id, name: student.name, login: student.email },
    });
  };

  const selected = list ? (list.find((student) => student.id === pickedId) ?? list[0] ?? null) : null;
  // What the second panel shows. A search that finds nobody leaves the student who was there: the panel would vanish and
  // the search field stretch over the whole window while it is typed in.
  // (The row of the answer, not of `list`: a starred one is a new object at every render.)
  const lastSelected = useLatched(page?.students.find((student) => student.id === selected?.id) ?? null);

  const onRow = (student: { id: string }) => {
    chosen.unmark();
    setPickedId(student.id);
    // A second press on the row whose summary is shown asks for more of him.
    if (!theme.tablet || student.id === selected?.id) openStudent(student);
  };
  const rows = (list ?? []).map((student, index, all) => (
    <StudentRow
      key={student.id}
      student={student}
      now={now}
      onPress={onRow}
      onToggleFavorite={toggleFavorite}
      namesake={namesakes.has(student.id)}
      withOther={withOther(student)}
      asked={askedOf(state)}
      selected={theme.tablet ? student.id === selected?.id : student.id === chosen.markedId}
      panel={theme.tablet}
      divider={index < all.length - 1}
      rowRef={student.id === chosen.rowId ? chosen.rowRef : undefined}
    />
  ));

  // ── the toolbar ────────────────────────────────────────────────────────────────────────────────
  const scopeOptions = {
    scopes: true,
    favoritesLabel: dict.students.scope.favorites,
    sort: true,
  };
  const resolvedScope = page?.scope ?? null;
  const groups = studentGroups(state, resolvedScope, page?.counts ?? null, dict.students, scopeOptions);
  const toolbar = (
    <ListToolbar
      search={{
        value: state.q,
        onChange: (q) => setState((current) => withStudentQuery(current, q)),
        placeholder: dict.students.toolbar.searchPlaceholder,
        accessibilityLabel: dict.students.scope.searchAria,
        clearLabel: dict.students.scope.reset,
      }}
      triggerLabel={studentTriggerLabel(resolvedScope, dict.students, scopeOptions, screenTitle('teacher.students', m.shell.tabs))}
      count={studentTriggerCount(state, resolvedScope, page?.counts ?? null)}
      panelTitle={bar.panelTitle}
      groups={groups}
      onSelect={choose}
      chips={studentChips(groups, page?.total ?? null)}
      onRemoveChip={(key) => setState((current) => withoutStudentChip(current, key))}
      onReset={() => setState(withoutStudentFilters)}
      resetLabel={bar.resetAll}
      doneLabel={bar.done}
      removeChipLabel={bar.removeFilter}
      foundLabel={studentFoundLabel(state, page ? page.total : null, dict.students)}
      testID="students-toolbar"
    />
  );

  const emptyText = studentListEmpty(state, resolvedScope, dict.students);
  const beside = selected ?? (emptyText ? lastSelected : null);
  const filtered = state.activity !== null || state.hw !== null;
  // Of everybody the teacher works with, whatever the list shows — an empty «★ Избранные» as well: it is the way to «Согласия родителей». Over the answer
  // to a search or a filter it would be about other people.
  const counter = page && state.q.trim() === '' && !filtered ? <ConsentCounterRow consents={page.consents} all={page.counts.all} /> : null;

  // Loading and failure never hide the header and the toolbar: adding a student does not depend on the list.
  const placeholder = list ? (
    emptyText ? (
      <EmptyState
        variant={theme.tablet ? 'plain' : 'panel'}
        title={emptyText.title}
        // The why of an empty list is a hint (design doc §1a): with hints off the title alone.
        hint={hintsOn ? (emptyText.hint ?? undefined) : undefined}
        action={
          filtered ? (
            <Button label={bar.resetAll} variant="outline" onPress={() => setState(withoutStudentFilters)} testID="students-empty-reset" />
          ) : resolvedScope === 'favorites' ? (
            <Button
              label={dict.students.scope.all}
              variant="outline"
              rightIcon="forward"
              onPress={() => choose('scope', 'all')}
              testID="students-empty-all"
            />
          ) : undefined
        }
        testID="students-no-matches"
      />
    ) : (
      <EmptyState variant={theme.tablet ? 'plain' : 'panel'} title={mt.empty} testID="students-empty" />
    )
  ) : studentsFailure ? (
    <LoadFailure query={students} testID="students-error" />
  ) : (
    <LoadingState variant="list" count={6} accessibilityLabel={m.common.a11y.loading} testID="students-loading" />
  );

  const footer =
    page && list && list.length > 0 ? (
      <ListFooter
        // A student who has just lost his star is on the screen, not in the count.
        shown={page.students.length}
        total={page.total}
        nextShow={page.nextShow}
        // Not while the first star only names the tab.
        loading={portion.growing && state.show === page.nextShow}
        failure={portion.growFailure}
        onMore={() => {
          if (portion.growFailure) void students.refetch();
          else setState((current) => withMoreStudents(current, page.nextShow));
        }}
        testID="students"
      />
    ) : null;
  // Cached students stay on the screen when a refresh fails: say so instead of replacing them.
  const refreshFailure = list && !portion.growFailure ? refreshFailureOf(students) : null;

  return (
    <>
      <Screen
        testID="teacher-students-screen"
        header={
          <ShellAppBar
            titleNode={<SectionTitleSwitch active="teacher.students" />}
            aside={
              <Button
                // The screen is «Ученики»: the button says the verb, a screen reader hears the whole name.
                label={dict.planner.common.add}
                accessibilityLabel={t.newStudent}
                leftIcon="plus"
                onPress={() => {
                  setNotice(null);
                  setOverlay({ kind: 'create' });
                }}
                testID="students-add"
              />
            }
          />
        }
        scroll={!theme.tablet}
        maxWidth="full"
        scrollRef={scrollRef}
        onRefresh={refresh}
        refreshing={refreshing}
      >
        {notice ? (
          <Notice
            tone={notice.tone}
            text={notice.text}
            action={notice.open ? <OpenStudent student={notice.open} onPress={openStudent} testID="students-notice-open" /> : undefined}
            onDismiss={() => setNotice(null)}
            dismissLabel={m.common.actions.close}
            testID="students-notice"
          />
        ) : null}
        {refreshFailure ? <Notice tone="error" text={errorText(refreshFailure.error, m.common.errors.generic)} testID="students-refresh-error" /> : null}

        {theme.tablet ? (
          <Panels testID="students-panels">
            <Panel edges weight={3} padded={false} scrollRef={panelRef} refreshing={refreshing} onRefresh={refresh} testID="students-list">
              <View style={styles.panelHead}>{toolbar}</View>
              {/* A row of the panel, as in «Аккаунты»: a hairline parts it from the students. */}
              {counter ? <View style={styles.counter}>{counter}</View> : null}
              {list && list.length > 0 ? (
                <>
                  <View style={switching ? styles.stale : null}>{rows}</View>
                  {footer}
                </>
              ) : (
                <View style={styles.panelBody}>{placeholder}</View>
              )}
            </Panel>
            {beside ? (
              <Panel weight={2} header={<StudentSummaryHead student={beside} onActions={(student) => setOverlay({ kind: 'actions', student })} />} contentStyle={styles.summary} testID="students-summary">
                <StudentSummary
                  // Another student must not show this one's reads while its own are on their way.
                  key={beside.id}
                  student={beside}
                />
              </Panel>
            ) : list || studentsFailure ? null : (
              // The place of the summary while the list loads: the first panel does not shrink when it arrives.
              <Panel weight={2}>
                <LoadingState variant="list" count={3} accessibilityLabel={m.common.a11y.loading} />
              </Panel>
            )}
          </Panels>
        ) : (
          <>
            {toolbar}
            {counter}
            {list && list.length > 0 ? (
              <>
                <View style={switching ? styles.stale : null}>
                  <ListCard testID="students-list">{rows}</ListCard>
                </View>
                {footer}
              </>
            ) : (
              placeholder
            )}
          </>
        )}
      </Screen>
      {/* Beside the screen, whose tree is another one in a narrow window: a half-typed new student was gone with a split. */}
      <StudentActionsSheet student={overlay?.kind === 'actions' ? overlay.student : null} onClose={closeOverlay} onAssign={onAssign} onCall={onCall} onResetPassword={onResetPassword} onClosed={openQueued} />
      <CreateStudentSheet
        visible={overlay?.kind === 'create'}
        onClose={closeOverlay}
        onCreated={(credentials) => {
          // He gets a star from the server: with the first one the list would go over to the favourites, and the forty-five others were gone.
          const favorites = page?.counts.favorites;
          setState((current) => withFirstStar(current, favorites));
          showCredentials(credentials);
        }}
        onClosed={openQueued}
      />
      <CredentialsSheet
        credentials={overlay?.kind === 'credentials' ? overlay.credentials : null}
        onDone={() => {
          const shown = overlay?.kind === 'credentials' ? overlay.credentials : null;
          release();
          closeOverlay();
          announce({
            tone: 'success',
            text: format(shown?.changed ? mt.passwordChanged : mt.created, { name: shown?.name ?? '' }),
            ...(shown?.studentId ? { open: { id: shown.studentId, name: shown.name } } : null),
          });
        }}
      />
      <ResetPasswordSheet
        student={overlay?.kind === 'reset' ? overlay.student : null}
        onClose={closeOverlay}
        onDone={({ id, name, login = '' }, password) => showCredentials({ name, login, password, changed: true, studentId: id })}
        onClosed={openQueued}
        onMissing={(message) => {
          closeOverlay();
          announce({ tone: 'error', text: message });
        }}
      />
      {starRefusal ? (
        <UndoToast key={`refused-${starRefusal.id}`} text={starRefusal.text} tone="error" undoLabel={m.common.actions.retry} onUndo={() => retryStar(starRefusal)} testID="students-star-refused" />
      ) : unstarred.toast ? (
        <UndoToast
          // Another student is another message: it comes in anew and is spoken.
          key={unstarred.toast.id}
          text={format(mt.unstarred, { name: unstarred.toast.name })}
          undoLabel={m.common.marks.putBack}
          onUndo={() => {
            const { toast } = unstarred;
            if (!toast) return;
            unstarred.forget(toast.id);
            favorite.mutate({ ...toast, favorite: true });
          }}
          testID="students-unstarred"
        />
      ) : (
        <DeletedLessonToast />
      )}
    </>
  );
}

const useStyles = makeStyles((t) => ({
  // The list panel of a tablet, as on «Звонки»: the toolbar over rows that bring their own padding and hairlines.
  panelHead: { paddingHorizontal: t.space.card, paddingTop: t.space.lg, paddingBottom: t.space.xs },
  counter: { borderBottomWidth: t.borders.hairline, borderBottomColor: t.colors.rowBorder },
  panelBody: { paddingHorizontal: t.space.card, paddingTop: t.space.md },
  // The lists stand off the button over them.
  summary: { paddingTop: t.space.lg },
  // The rows of the previous selection while the new one loads (the site's `.shbz-list-results`).
  stale: { opacity: 0.55 },
}));

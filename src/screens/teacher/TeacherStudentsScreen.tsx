import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { View, type ScrollViewInstance } from 'react-native';

import { errorText, qk, useApi } from '@/api';
import type { TeacherStudentRow } from '@/api/types';
import { LoadFailure, loadFailureOf } from '@/components/load-failure';
import { format, useI18n } from '@/i18n';
import { useAppNavigation, useRefetchOnFocus } from '@/navigation';
import { useCurrentUser, useHintsEnabled } from '@/providers';
import { ListToolbar } from '@/components/list-toolbar';
import { SectionTitleSwitch, ShellAppBar, screenTitle } from '@/screens/shell';
import { useNowTick } from '@/services/clock';
import { usePullRefresh } from '@/services/query';
import { makeStyles, useTheme } from '@/theme';
import { Button, EmptyState, ListCard, LoadingState, Notice, Panel, Panels, Screen, Text } from '@/ui';

import { CreateStudentSheet } from './students/create-student-sheet';
import { CredentialsSheet, type CreatedCredentials } from './students/credentials-sheet';
import { heldCredentials, holdCredentials, releaseCredentials } from './students/held-credentials';
import { invalidateStudents } from './students/invalidate-students';
import {
  INITIAL_STUDENT_LIST,
  studentChips,
  studentFoundLabel,
  studentGroups,
  studentListEmpty,
  studentTriggerLabel,
  toStudentListQuery,
  withMoreStudents,
  withStudentChoice,
  withStudentQuery,
  withoutStudentChip,
  withoutStudentFilters,
  type StudentListState,
} from './students/list-state';
import { ResetPasswordSheet } from './students/reset-password-sheet';
import { StudentActionsSheet, type StudentAction, type StudentActionsTarget } from './students/student-actions-sheet';
import { StudentRow } from './students/student-row';
import { StudentSummary } from './students/student-summary';

type ListNotice = { tone: 'success' | 'error'; text: string };

type StudentTarget = { id: string; name: string };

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
 * default as a removable chip. The list opens on the favorites (everyone when there are none); a search
 * looks at every student. Rows come in portions of 30 with «Показать ещё».
 *
 * A row: the avatar, the name, «ДЗ до 7 дек. · занимался вчера» and the star. A phone row opens the student's
 * card on «Об ученике»; a tablet shows the list on the left and the selected student's summary on the
 * right, with the login and the password reset behind its "⋯". Deleting a student is the developer's.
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
  const scrollRef = useRef<ScrollViewInstance>(null);
  // «занимался вчера» of the rows; a minute is as fine as they show.
  const now = useNowTick(60_000);

  const [state, setState] = useState<StudentListState>(INITIAL_STUDENT_LIST);
  const [notice, setNotice] = useState<ListNotice | null>(null);
  const userId = useCurrentUser().id;
  // A password not yet confirmed with «Готово» comes back when the list is opened again.
  const [overlay, setOverlay] = useState<Overlay | null>(() => {
    const credentials = heldCredentials(userId);
    return credentials ? { kind: 'credentials', credentials } : null;
  });
  // The sheet to open once the current one has finished closing.
  const queued = useRef<Overlay | null>(null);
  // The student whose summary the tablet's second panel shows; null = the first of the list.
  const [pickedId, setPickedId] = useState<string | null>(null);
  // Stars toggled but not yet confirmed: the row shows the new state at once (the site's `useOptimistic`).
  const [starred, setStarred] = useState<ReadonlyMap<string, boolean>>(new Map());

  const query = toStudentListQuery(state);
  const students = useQuery({
    queryKey: qk('teacherStudents', 'listStudents', query),
    queryFn: () => api.teacherStudents.listStudents(query),
    // The previous rows stay (dimmed) while the new selection loads, like the site's `.shbz-list-results`.
    placeholderData: keepPreviousData,
  });
  const page = students.data;
  const switching = students.isPlaceholderData;
  const list = page?.students.map((student) => {
    const favorite = starred.get(student.id);
    return favorite === undefined ? student : { ...student, favorite };
  });
  useRefetchOnFocus([students]);
  const studentsFailure = loadFailureOf(students);

  const { refreshing, refresh } = usePullRefresh([students]);

  const announce = (next: ListNotice) => setNotice(next);
  // A banner is useless below the fold: every new one brings the page back to its top.
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => scrollRef.current?.scrollTo({ y: 0, animated: true }), NOTICE_SCROLL_DELAY_MS);
    return () => clearTimeout(timer);
  }, [notice]);

  const favorite = useMutation({
    mutationFn: (input: { id: string; favorite: boolean }) => api.teacherStudents.setStudentFavorite(input.id, input.favorite),
    onMutate: (input) => setStarred((current) => new Map(current).set(input.id, input.favorite)),
    onError: (error, input) => {
      setStarred((current) => {
        const next = new Map(current);
        next.delete(input.id);
        return next;
      });
      announce({
        tone: 'error',
        text: errorText(error, dict.students.favorites.failed),
      });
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

  const closeOverlay = () => {
    queued.current = null;
    setOverlay(null);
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

  const onAction = (action: StudentAction, student: StudentActionsTarget) => {
    if (action === 'open') {
      closeOverlay();
      openStudent(student);
      return;
    }
    // The banner of the previous action would read as the result of this one.
    setNotice(null);
    switchOverlay({
      kind: 'reset',
      student: { id: student.id, name: student.name },
    });
  };

  const selected = list ? (list.find((student) => student.id === pickedId) ?? list[0] ?? null) : null;

  const rows = (list ?? []).map((student, index, all) => (
    <StudentRow
      key={student.id}
      student={student}
      now={now}
      onPress={theme.tablet ? (picked) => setPickedId(picked.id) : openStudent}
      onToggleFavorite={(row: TeacherStudentRow) => favorite.mutate({ id: row.id, favorite: !row.favorite })}
      selected={theme.tablet && student.id === selected?.id}
      panel={theme.tablet}
      divider={index < all.length - 1}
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
      count={page ? page.total : null}
      panelTitle={bar.panelTitle}
      groups={groups}
      onSelect={(key, value) => setState((current) => withStudentChoice(current, key, value))}
      chips={studentChips(groups)}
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
  const filtered = state.activity !== null || state.hw !== null;

  // Loading and failure never hide the header and the toolbar: adding a student does not depend on the list.
  const placeholder = list ? (
    emptyText ? (
      <EmptyState
        variant="panel"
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
              onPress={() => setState((current) => withStudentChoice(current, 'scope', 'all'))}
              testID="students-empty-all"
            />
          ) : undefined
        }
        testID="students-no-matches"
      />
    ) : (
      <EmptyState title={mt.empty} testID="students-empty" />
    )
  ) : studentsFailure ? (
    <LoadFailure query={students} testID="students-error" />
  ) : (
    <LoadingState variant="list" count={6} accessibilityLabel={m.common.a11y.loading} testID="students-loading" />
  );

  // «Показано 30 из 120» and «Показать ещё» under the rows.
  const footer =
    page && list && list.length > 0 && page.total > list.length ? (
      <View style={styles.footer}>
        <Text variant="small" color="textMuted" align="center" testID="students-shown">
          {format(dict.students.scope.shownOf, {
            shown: list.length,
            total: page.total,
          })}
        </Text>
        {page.nextShow !== null ? (
          <Button
            label={dict.students.scope.showMore}
            variant="outline"
            loading={switching}
            onPress={() => setState((current) => withMoreStudents(current, page.nextShow))}
            testID="students-more"
          />
        ) : (
          <Text variant="small" color="textMuted" align="center" testID="students-refine">
            {dict.students.scope.refineSearch}
          </Text>
        )}
      </View>
    ) : null;

  return (
    <Screen
      testID="teacher-students-screen"
      header={
        <ShellAppBar
          titleNode={<SectionTitleSwitch active="teacher.students" />}
          aside={
            <Button
              // The screen is «Ученики»: the button says the verb, a screen reader hears the whole name.
              label={dict.planner.common.add}
              accessibilityLabel={t.addStudent}
              leftIcon="plus"
              onPress={() => {
                setNotice(null);
                setOverlay({ kind: 'create' });
              }}
              testID="students-add"
              // A phone shows the header controls in a row of their own: the button keeps its own width there.
              style={styles.add}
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
        <Notice tone={notice.tone} text={notice.text} onDismiss={() => setNotice(null)} dismissLabel={m.common.actions.close} testID="students-notice" />
      ) : null}
      {/* Cached students stay on screen when a refresh fails (offline): say so instead of replacing them. */}
      {students.isError && list ? <Notice tone="error" text={errorText(students.error, m.common.errors.generic)} testID="students-refresh-error" /> : null}

      {toolbar}

      {!list || list.length === 0 ? (
        placeholder
      ) : theme.tablet ? (
        <Panels testID="students-panels">
          <Panel weight={2} padded={false} contentStyle={styles.listPanel} testID="students-list">
            <View style={switching ? styles.stale : null}>{rows}</View>
            {footer}
          </Panel>
          <Panel weight={3} testID="students-summary">
            {selected ? (
              <StudentSummary
                // Another student must not show this one's reads while its own are on their way.
                key={selected.id}
                student={selected}
                onActions={(student) => setOverlay({ kind: 'actions', student })}
              />
            ) : null}
          </Panel>
        </Panels>
      ) : (
        <>
          <View style={switching ? styles.stale : null}>
            <ListCard testID="students-list">{rows}</ListCard>
          </View>
          {footer}
        </>
      )}

      <StudentActionsSheet student={overlay?.kind === 'actions' ? overlay.student : null} onClose={closeOverlay} onSelect={onAction} onClosed={openQueued} />
      <CreateStudentSheet
        visible={overlay?.kind === 'create'}
        onClose={closeOverlay}
        onCreated={(credentials) => {
          holdCredentials(userId, credentials);
          switchOverlay({ kind: 'credentials', credentials });
        }}
        onClosed={openQueued}
      />
      <CredentialsSheet
        credentials={overlay?.kind === 'credentials' ? overlay.credentials : null}
        title={dict.students.createForm.createdTitle}
        onDone={() => {
          releaseCredentials();
          closeOverlay();
          announce({ tone: 'success', text: mt.created });
        }}
      />
      <ResetPasswordSheet
        student={overlay?.kind === 'reset' ? overlay.student : null}
        onClose={closeOverlay}
        onDone={() => {
          closeOverlay();
          announce({ tone: 'success', text: mt.passwordChanged });
        }}
        onMissing={(message) => {
          closeOverlay();
          announce({ tone: 'error', text: message });
        }}
      />
    </Screen>
  );
}

const useStyles = makeStyles((t) => ({
  add: { alignSelf: 'flex-start' },
  // Rows bring their own height and hairlines; the panel adds the card's top and bottom room.
  listPanel: { gap: 0, paddingVertical: t.space.sm },
  footer: {
    gap: t.space.sm,
    alignItems: 'center',
    paddingVertical: t.space.md,
  },
  // The rows of the previous selection while the new one loads (the site's `.shbz-list-results`).
  stale: { opacity: 0.55 },
}));

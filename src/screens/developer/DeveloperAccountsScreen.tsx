import { FlashList, type FlashListRef } from '@shopify/flash-list';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { Platform, RefreshControl, View, type TextInputInstance } from 'react-native';

import { errorText, isNetworkError, qk, useApi } from '@/api';
import type { AccountStudentRow, AccountTeacherRow, ConsentListQuery } from '@/api/types';
import { ConsentCounterRow } from '@/components/consent-counter';
import { LIST_PAGE, ListPageHeader, useListPageStyle, useListTop } from '@/components/list-page';
import { ListToolbar } from '@/components/list-toolbar';
import { LoadFailure, loadFailureOf, refreshFailureOf } from '@/components/load-failure';
import { UndoToast } from '@/components/undo-toast';
import { format, useI18n } from '@/i18n';
import { useAppNavigation, useRefetchOnFocus, useScreenFocused, useSectionOpened, type ScreenParams } from '@/navigation';
import { useHintsEnabled } from '@/providers';
import { SectionTitleSwitch, ShellAppBar } from '@/screens/shell';
import {
  CredentialsSheet,
  invalidateStudents,
  useNoticeScroll,
  useUnstarred,
  withNamedFavorites,
  type CreatedCredentials,
  useOnLeave,
  useStarRefusal,
  type StarPress,
  type StarRefusal,
} from '@/screens/teacher/students';
import { askedOf, namesakesOf } from '@/screens/teacher/students/asked-fact';
import { OpenStudent } from '@/screens/teacher/students/open-student';
import { useHeldCredentials } from '@/screens/teacher/students/use-held-credentials';
import { useNowTick } from '@/services/clock';
import { usePullRefresh } from '@/services/query';
import { makeStyles, motion, useTheme } from '@/theme';
import { Button, Card, EmptyState, LoadingState, Notice, Panel, Panels, Screen, Text } from '@/ui';

import {
  accountChips,
  accountTriggerCount,
  accountGroups,
  accountListEmpty,
  accountTriggerLabel,
  hasAccountFilters,
  initialAccountList,
  toAccountListQuery,
  withChoice,
  withFirstStar,
  withMore,
  withoutChip,
  withoutFilters,
  withQuery,
  withRole,
  type AccountListState,
  type AccountRole,
} from './accounts/accounts-logic';
import { CreateAccountFields } from './accounts/create-account-fields';
import { CreateAccountSheet } from './accounts/create-account-sheet';
import { CreateAccountSubmit } from './accounts/create-account-submit';
import { DeleteTeacherDialog } from './accounts/delete-teacher-dialog';
import { ResetTeacherPasswordSheet } from './accounts/reset-teacher-password-sheet';
import { StudentRow } from './accounts/student-row';
import { TeacherActionsSheet, type TeacherAction } from './accounts/teacher-actions-sheet';
import { TeacherRow } from './accounts/teacher-row';
import { useCreateAccountForm } from './accounts/use-create-account-form';
import { ListSlice } from './list-slice';

/** `open` — the student it is about: «Открыть» leads to his card. */
type PageNotice = { tone: 'success' | 'error'; text: string; open?: { id: string; name: string } };

type Target = { id: string; name: string; login: string };

/** Route params of `developer.accounts` (`?activity=inactive`, 94 §4.3). */
export type DeveloperAccountsScreenProps = NonNullable<ScreenParams['developer.accounts']>;

/** The one sheet or dialog that is open; two modals are never on screen together. */
type Overlay =
  | { kind: 'create' }
  | { kind: 'credentials'; credentials: CreatedCredentials; role: AccountRole }
  | { kind: 'teacher'; teacher: AccountTeacherRow }
  | { kind: 'resetTeacher'; teacher: Target }
  | { kind: 'deleteTeacher'; teacher: AccountTeacherRow };

const credentialsOverlay = (credentials: CreatedCredentials): Overlay => ({ kind: 'credentials', credentials, role: credentials.role ?? 'STUDENT' });

const EVERYBODY: ConsentListQuery = { scope: 'all' };

type Row = { kind: 'teacher'; teacher: AccountTeacherRow } | { kind: 'student'; student: AccountStudentRow };

/**
 * `developer.accounts` (91-sync-developer C1–C3, §3.1; 93-sync-developer C4; 94 R5; the site's
 * `/developer/accounts`): one list per tab — students or teachers — with the platform's one search pattern:
 * the search field (inside the tab), the «что показано» sheet (the tab, the students' scope — his favorites or
 * everyone —, the tab's filters, the order) and a removable chip for every filter in force. The server resolves
 * the scope (the favorites while he has any; a search covers everyone), searches, filters, sorts and cuts
 * portions of 30 («Показать ещё», up to 300). The header title switches «Аккаунты · Звонки». A student row
 * opens the student's card (its «⋯» holds the login, a password reset and deletion for the developer); its
 * star toggles the favorite, and the first one leaves everyone on the screen (99 O11: the favorites come first the next time
 * the section is opened); one taken off on the favorites leaves the row in its place and offers «Вернуть» (`useUnstarred`). A teacher row opens a sheet with the password reset and deletion — his lessons
 * stay without a leader. «Новый аккаунт» is behind the header button on a phone and the panel next to the
 * list on a tablet. `?activity=inactive` (the statistics' link) opens the students with that filter.
 */
export function DeveloperAccountsScreen({ activity }: DeveloperAccountsScreenProps = {}) {
  const styles = useStyles();
  const theme = useTheme();
  const api = useApi();
  const queryClient = useQueryClient();
  const { dict, m } = useI18n();
  const hintsOn = useHintsEnabled();
  const t = dict.students.accounts;
  const d = dict.students.directory;
  const bar = dict.students.toolbar;
  const navigation = useAppNavigation();
  // A second press on «аккаунты» in the dock brings the list to its top.
  const listRef = useListTop<FlashListRef<Row>>();
  // The first field of the tablet's «Новый аккаунт»: the focus comes back to it after the credentials.
  const nameRef = useRef<TextInputInstance>(null);
  // «занимался вчера» of the rows; a minute is as fine as they show.
  const now = useNowTick(60_000);

  const [state, setState] = useState<AccountListState>(() => initialAccountList({ activity }));
  // A new arrival with another link replaces the filters on screen.
  const [seenActivity, setSeenActivity] = useState(activity);
  if (seenActivity !== activity) {
    setSeenActivity(activity);
    setState(initialAccountList({ activity }));
  }
  // From another section: the name that was typed here last is done with, as on «Ученики» and «Темы».
  useSectionOpened('developer.accounts', () => setState((current) => withQuery(current, '')));
  // Stars toggled here, shown at once until the list has been read again (the site's optimistic star).
  const [starred, setStarred] = useState<ReadonlyMap<string, boolean>>(() => new Map());
  const [notice, setNotice] = useState<PageNotice | null>(null);
  // A password not yet confirmed with «Готово» comes back when the page is opened again, or comes to the front; confirmed on the card of a
  // student, it is gone from here as well.
  const { waiting, hold, release } = useHeldCredentials();
  const [overlay, setOverlay] = useState<Overlay | null>(waiting ? credentialsOverlay(waiting) : null);
  const focused = useScreenFocused();
  const [wasFocused, setWasFocused] = useState(focused);
  if (focused !== wasFocused) {
    setWasFocused(focused);
    if (focused && overlay === null && waiting) setOverlay(credentialsOverlay(waiting));
  }
  if (overlay?.kind === 'credentials' && waiting === null) setOverlay(null);
  // The sheet to open once the current one has finished closing.
  const queued = useRef<Overlay | null>(null);

  const query = toAccountListQuery(state);
  const accounts = useQuery({
    queryKey: qk('accounts', 'listAccounts', query),
    queryFn: () => api.accounts.listAccounts(query),
    // The previous rows stay (dimmed) while the new selection loads, like the site's `.shbz-list-results`.
    placeholderData: keepPreviousData,
  });
  // How many parents of the whole school have answered: of the developer's own stars it was five of seven (round 9). The same read opens «Согласия
  // родителей», which he sees in full.
  const consents = useQuery({
    queryKey: qk('consent', 'listStudentConsents', EVERYBODY),
    queryFn: () => api.consent.listStudentConsents(EVERYBODY),
    enabled: state.role === 'students',
  });
  // That row stands over the list: the first time the two come together, or it would push the rows down under the finger.
  const [isCounted, setIsCounted] = useState(false);
  if (!isCounted && (state.role !== 'students' || consents.data !== undefined || loadFailureOf(consents) !== null)) setIsCounted(true);
  const page = isCounted ? accounts.data : undefined;
  const failure = loadFailureOf(accounts);
  const refreshFailure = refreshFailureOf(accounts);
  const listStyle = useListPageStyle();
  const switching = accounts.isPlaceholderData;
  useRefetchOnFocus(state.role === 'students' ? [accounts, consents] : [accounts]);

  /** Accounts changed: this list and every staff read that lists students or teachers' work. */
  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: qk('accounts') });
    invalidateStudents(queryClient);
  };

  // The scope the server answered with (its default while nothing was picked); none on the teachers' tab.
  const resolvedScope = page && page.role === 'students' ? page.scope : null;
  const unstarred = useUnstarred<AccountStudentRow>([state.role, resolvedScope ?? '', state.q.trim(), state.activity ?? '', state.hw ?? '', state.sort].join('|'));
  const refused = useStarRefusal();
  useOnLeave(() => setNotice(null));
  const { refreshing, refresh: reread } = usePullRefresh([accounts, state.role === 'students' && consents]);
  const refresh = () => {
    unstarred.clear();
    reread();
  };

  /** A banner is useless below the fold: bring the list back to its top with it. */
  const announce = (next: PageNotice) => setNotice(next);
  useNoticeScroll(listRef, notice);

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

  const onTeacherAction = (action: TeacherAction, teacher: AccountTeacherRow) => {
    // The banner of the previous action would read as the result of this one.
    setNotice(null);
    switchOverlay(action === 'resetPassword' ? { kind: 'resetTeacher', teacher: { id: teacher.id, name: teacher.name, login: teacher.email } } : { kind: 'deleteTeacher', teacher });
  };

  const dropStar = (id: string) =>
    setStarred((current) => {
      const next = new Map(current);
      next.delete(id);
      return next;
    });
  const favorite = useMutation({
    mutationFn: (input: StarPress) => api.teacherStudents.setStudentFavorite(input.id, input.favorite),
    onMutate: (input) => {
      refused.clear();
      setStarred((current) => new Map(current).set(input.id, input.favorite));
    },
    onError: (error, input) => {
      dropStar(input.id);
      unstarred.forget(input.id);
      refused.note(input, error);
      if (isNetworkError(error)) invalidate();
    },
    onSuccess: (_result, input) => {
      // The favorites scope and its count follow the star; so do the teachers' student reads.
      invalidateStudents(queryClient);
      void queryClient.invalidateQueries({ queryKey: qk('accounts') }).finally(() => dropStar(input.id));
    },
  });
  const toggleFavorite = (student: AccountStudentRow) => {
    // At the press, before the answer: a search or a filter pressed right after it keeps everyone too.
    if (page) {
      const { favorites } = page.counts;
      const named = (current: AccountListState) =>
        student.favorite ? withNamedFavorites(current, resolvedScope) : resolvedScope === 'favorites' ? current : withFirstStar(current, favorites);
      // A tab named and the same tab by default are the same rows: with them in hand the list does not dim under the finger.
      const kept = named(state);
      if (kept !== state && !switching) queryClient.setQueryData(qk('accounts', 'listAccounts', toAccountListQuery(kept)), page);
      setState(named);
    }
    if (!student.favorite) unstarred.forget(student.id);
    else if (page?.role === 'students' && resolvedScope === 'favorites') {
      unstarred.takeOff(
        student,
        unstarred.withKept(page.rows).findIndex((row) => row.id === student.id),
      );
    }
    favorite.mutate({ id: student.id, name: student.name, favorite: !student.favorite });
  };
  const openStudent = (student: AccountStudentRow) => navigation.open({ screen: 'teacher.student.about', studentId: student.id });

  // The form of «Новый аккаунт» lives in the screen: a sheet on a phone, the panel next to the list on a tablet.
  const createForm = useCreateAccountForm({
    onCreated: (account, credentials) => {
      invalidate();
      const next: Overlay = { kind: 'credentials', credentials, role: account.role };
      hold({ ...credentials, role: account.role });
      // From the sheet: the credentials open once it has closed. From the tablet panel nothing is open.
      if (overlay?.kind === 'create') switchOverlay(next);
      else setOverlay(next);
    },
  });

  // The form stands in the panel of a tablet and in a sheet of a narrow window: one that has been begun goes with the window.
  const [wasTablet, setWasTablet] = useState(theme.tablet);
  if (theme.tablet !== wasTablet) {
    setWasTablet(theme.tablet);
    const begun = [createForm.name, createForm.login, createForm.password].some((value) => value.trim() !== '');
    if (theme.tablet && overlay?.kind === 'create') setOverlay(null);
    if (!theme.tablet && overlay === null && begun) setOverlay({ kind: 'create' });
  }

  const rows: Row[] =
    page?.role === 'teachers'
      ? page.rows.map((teacher) => ({ kind: 'teacher', teacher }))
      : unstarred.withKept(page?.rows ?? []).map((student) => {
          const star = starred.get(student.id);
          return { kind: 'student', student: star === undefined ? student : { ...student, favorite: star } };
        });

  const studentOf = (id: string) => rows.flatMap((row) => (row.kind === 'student' && row.student.id === id ? [row.student] : [])).at(0);
  const starRefusal = refused.refusal && studentOf(refused.refusal.id)?.favorite !== refused.refusal.favorite ? refused.refusal : null;
  const retryStar = ({ id, name, favorite: wanted }: StarRefusal) => {
    const student = studentOf(id);
    if (student) toggleFavorite(student);
    else favorite.mutate({ id, name, favorite: wanted });
  };

  // Two accounts of one name on the screen are told apart by the login.
  const namesakes = namesakesOf(rows.map((row) => (row.kind === 'teacher' ? row.teacher : row.student)));

  const chips = accountChips(state, dict.students, page && page.role === state.role ? page.found : null);
  const openCreate = () => {
    setNotice(null);
    setOverlay({ kind: 'create' });
  };

  const notices = (
    <>
        {notice ? (
          <Notice
            tone={notice.tone}
            text={notice.text}
            action={notice.open ? <OpenStudent student={notice.open} onPress={({ id }) => navigation.open({ screen: 'teacher.student.about', studentId: id })} testID="accounts-notice-open" /> : undefined}
            onDismiss={() => setNotice(null)}
            dismissLabel={m.common.actions.close}
            testID="accounts-notice"
          />
        ) : null}
        {/* The list stays on screen when a refresh fails (offline): say so instead of replacing it. */}
        {refreshFailure && page ? (
          <Notice tone="error" text={errorText(refreshFailure.error, m.common.errors.generic)} testID="accounts-refresh-error" />
        ) : null}
      </>
    );

    const toolbar = (
      <ListToolbar
        search={{
          value: state.q,
          onChange: (q) => setState((current) => withQuery(current, q)),
          placeholder: dict.students.toolbar.searchPlaceholder,
          accessibilityLabel: d.searchAria,
          clearLabel: dict.students.scope.reset,
        }}
        triggerLabel={accountTriggerLabel(state, resolvedScope, dict.students)}
        count={accountTriggerCount(state, resolvedScope, page?.counts ?? null)}
        panelTitle={d.panelTitle}
        groups={accountGroups(state, page?.counts ?? null, dict.students, resolvedScope)}
        onSelect={(key, value) => setState((current) => withChoice(current, key, value))}
        chips={chips}
        onRemoveChip={(key) => setState((current) => withoutChip(current, key))}
        onReset={() => setState(withoutFilters)}
        resetLabel={bar.resetAll}
        doneLabel={bar.done}
        removeChipLabel={bar.removeFilter}
        // «Найдено: 0» would say the empty state's line a second time.
        foundLabel={page && state.q.trim() && page.found > 0 ? format(bar.found, { n: page.found }) : null}
        testID="accounts-toolbar"
      />
    );

    // The order is not a filter: a search with «Новые» still says «not found», and only a filter offers the reset.
    const filtered = hasAccountFilters(state);

    // How many parents have answered, over the students alone; a search and a filter are about other people (100 §6.3).
    const counter =
      page?.role === 'students' && state.role === 'students' && !state.q.trim() && !filtered ? <ConsentCounterRow consents={consents.data} all={page.counts.students} /> : null;

    // The head of the list: on a phone the banners scroll with it, on a tablet they stand above the panels.
    const listHeader = (
      <>
        <View style={[styles.listHeader, theme.tablet ? styles.listHeaderPanel : null]}>
          {theme.tablet ? null : notices}
          {toolbar}
          {theme.tablet ? null : counter}
        </View>
        {/* A row of the panel's list, from edge to edge and with a line under it as the rows below. */}
        {theme.tablet && counter ? <View style={styles.counterRow}>{counter}</View> : null}
      </>
    );
    const empty = page ? accountListEmpty(state, resolvedScope, page.counts[state.role], dict.students) : null;

    // Loading and failure live inside the list, under the same toolbar: the search never jumps.
    const body = (
      <View style={theme.tablet ? styles.bodyPanel : null}>
        {page && empty ? (
          <EmptyState
            variant={theme.tablet ? 'plain' : 'panel'}
            title={empty.title}
            // The why of an empty list is a hint (design doc §1a): with hints off the title alone.
            hint={hintsOn ? (empty.hint ?? undefined) : undefined}
            action={
              filtered && empty.kind !== 'empty' ? (
                <Button label={bar.resetAll} variant="outline" onPress={() => setState(withoutFilters)} testID="accounts-empty-reset" />
              ) : undefined
            }
            testID={empty.kind === 'empty' ? 'accounts-empty' : empty.kind === 'favorites' ? 'accounts-favorites-empty' : 'accounts-no-matches'}
          />
        ) : failure ? (
          <LoadFailure query={accounts} testID="accounts-error" />
        ) : (
          <LoadingState variant="list" count={6} accessibilityLabel={m.common.a11y.loading} testID="accounts-loading" />
        )}
      </View>
    );

    // The toolbar already counts the list («Избранные 2»): how much of it is on screen is said only while something is not.
    const footer =
      page && rows.length > 0 && page.found > page.rows.length ? (
        <View style={[styles.footer, theme.tablet ? styles.footerPanel : null]}>
          <Text variant="small" color="textMuted" align="center" testID="accounts-shown">
            {format(dict.students.scope.shownOf, { shown: page.rows.length, total: page.found })}
          </Text>
          {page.nextShow !== null ? (
            <Button
              label={dict.students.scope.showMore}
              variant="outline"
              loading={switching}
              onPress={() => setState((current) => withMore(current, page.nextShow))}
              testID="accounts-more"
            />
          ) : (
            <Text variant="small" color="textMuted" align="center" testID="accounts-refine">
              {dict.students.scope.refineSearch}
            </Text>
          )}
        </View>
      ) : null;

    const appBar = (
      <ShellAppBar
        titleNode={<SectionTitleSwitch active="developer.accounts" />}
        aside={
          // A tablet shows the form itself in the panel next to the list.
          theme.tablet ? null : (
            <Button
              label={m.accounts.create.short}
              accessibilityLabel={t.newAccount}
              leftIcon="plus"
              onPress={openCreate}
              testID="accounts-add"
            />
          )
        }
      />
    );

    const list = (
      <FlashList
        ref={listRef}
        data={rows}
        extraData={[now, switching, starred, state]}
        keyExtractor={(row) => (row.kind === 'teacher' ? `t:${row.teacher.id}` : `s:${row.student.id}`)}
        getItemType={(row) => row.kind}
        renderItem={({ item, index }) => {
          const first = index === 0;
          const last = index === rows.length - 1;
          return (
            <View style={switching ? styles.stale : null}>
              <ListSlice first={first} last={last} inCard={theme.tablet}>
                {item.kind === 'teacher' ? (
                  <TeacherRow teacher={item.teacher} now={now} namesake={namesakes.has(item.teacher.id)} divider={!last} onPress={(teacher) => setOverlay({ kind: 'teacher', teacher })} />
                ) : (
                  <StudentRow student={item.student} now={now} namesake={namesakes.has(item.student.id)} asked={askedOf(state)} divider={!last} onPress={openStudent} onToggleFavorite={toggleFavorite} />
                )}
              </ListSlice>
            </View>
          );
        }}
        ListHeaderComponent={
          theme.tablet ? (
            listHeader
          ) : (
            <>
              <ListPageHeader>{appBar}</ListPageHeader>
              {listHeader}
            </>
          )
        }
        ListEmptyComponent={body}
        ListFooterComponent={footer}
        contentContainerStyle={theme.tablet ? styles.panelContent : listStyle}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        // On web any scroll event counts as a drag and would blur the search field while it is typed in.
        keyboardDismissMode={Platform.select({ ios: 'interactive', android: 'on-drag', default: 'none' })}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={refresh}
            tintColor={theme.colors.accentSolid}
            colors={[theme.colors.accentSolid]}
            progressBackgroundColor={theme.colors.cardBg}
          />
        }
        testID="accounts-list"
      />
    );

    return (
      <>
      <Screen
        testID="developer-accounts-screen"
        maxWidth="full"
        // A tablet: two panels down to the dock under a fixed header. A phone: the list is the page.
        {...(theme.tablet ? { header: appBar, scroll: false, bottomInset: false } : LIST_PAGE)}
      >
        {theme.tablet ? (
          <>
            {notices}
            <Panels>
              {/* Not a `Panel`: that one scrolls its children, and this list scrolls (and virtualises) itself. */}
              <Card padded={false} style={styles.listPanel} testID="accounts-directory">
                {list}
              </Card>
              <Panel weight={2} testID="accounts-create-panel">
                <Text variant="sectionTitle" accessibilityRole="header">
                  {t.newAccount}
                </Text>
                <CreateAccountFields form={createForm} nameRef={nameRef} />
                <CreateAccountSubmit form={createForm} />
              </Panel>
            </Panels>
          </>
        ) : (
          list
        )}
      </Screen>
      {/* Beside the screen, whose tree is another one in a narrow window: what is typed in them outlives a turn and a split. */}
      <CreateAccountSheet visible={overlay?.kind === 'create'} form={createForm} onClose={closeOverlay} onClosed={openQueued} />
      <CredentialsSheet
        credentials={overlay?.kind === 'credentials' ? overlay.credentials : null}
        onDone={() => {
          const role = overlay?.kind === 'credentials' ? overlay.role : 'STUDENT';
          const shown = overlay?.kind === 'credentials' ? overlay.credentials : null;
          release();
          closeOverlay();
          if (shown?.changed) {
            announce({ tone: 'success', text: format(m.teacher.students.passwordChanged, { name: shown.name }) });
            return;
          }
          // The new account must be on screen with the banner: its tab opens.
          setState((current) => withRole(current, role === 'TEACHER' ? 'teachers' : 'students'));
          announce({
            tone: 'success',
            text: format(m.teacher.students.accountOf, { name: shown?.name ?? '' }),
            ...(shown?.studentId ? { open: { id: shown.studentId, name: shown.name } } : null),
          });
          // The site returns the focus to the form's first field (the next account is typed right away). On a
          // phone the form's sheet is closed by now; on a tablet the panel's field takes it once the sheet is gone.
          if (theme.tablet) setTimeout(() => nameRef.current?.focus(), motion.duration.sheetOut);
        }}
      />

      <TeacherActionsSheet
        teacher={overlay?.kind === 'teacher' ? overlay.teacher : null}
        onClose={closeOverlay}
        onSelect={onTeacherAction}
        onClosed={openQueued}
      />
      <ResetTeacherPasswordSheet
        teacher={overlay?.kind === 'resetTeacher' ? overlay.teacher : null}
        onClose={closeOverlay}
        onDone={({ name, login = '' }, password) => {
          const credentials: CreatedCredentials = { name, login, password, changed: true, role: 'TEACHER' };
          hold(credentials);
          switchOverlay({ kind: 'credentials', credentials, role: 'TEACHER' });
        }}
        onClosed={openQueued}
        onMissing={(message) => {
          closeOverlay();
          invalidate();
          announce({ tone: 'error', text: message });
        }}
      />
      <DeleteTeacherDialog
        teacher={overlay?.kind === 'deleteTeacher' ? overlay.teacher : null}
        onClose={closeOverlay}
        onDeleted={() => {
          closeOverlay();
          invalidate();
          announce({ tone: 'success', text: t.notices.teacherDeleted });
        }}
        onMissing={(message) => {
          closeOverlay();
          invalidate();
          announce({ tone: 'error', text: message });
        }}
      />
      {starRefusal ? (
        <UndoToast key={`refused-${starRefusal.id}`} text={starRefusal.text} tone="error" undoLabel={m.common.actions.retry} onUndo={() => retryStar(starRefusal)} testID="accounts-star-refused" />
      ) : unstarred.toast ? (
        <UndoToast
          key={unstarred.toast.id}
          text={format(m.teacher.students.unstarred, { name: unstarred.toast.name })}
          undoLabel={m.common.marks.putBack}
          onUndo={() => {
            const { toast } = unstarred;
            if (!toast) return;
            unstarred.forget(toast.id);
            favorite.mutate({ ...toast, favorite: true });
          }}
          testID="accounts-unstarred"
        />
      ) : null}
    </>
  );
}

const useStyles = makeStyles((t) => ({
  listHeader: { gap: t.space.md, paddingBottom: t.space.md },
  // Rows of the previous selection, while the new one loads.
  stale: { opacity: 0.55 },
  footer: { gap: t.space.md, paddingTop: t.space.md },
  footerPanel: { paddingHorizontal: t.space.card, paddingBottom: t.space.card },
  // Tablet: the list is the content of the left panel, a card that runs down to the dock.
  listPanel: { flex: 3, minWidth: 0, minHeight: 0, overflow: 'hidden' },
  panelContent: { paddingBottom: t.space.lg },
  // «Звонки» is one tap away under the same title: the toolbar and the first row stand at the same place there.
  listHeaderPanel: { paddingHorizontal: t.space.card, paddingTop: t.space.card, paddingBottom: t.space.xs },
  counterRow: { borderBottomWidth: t.borders.hairline, borderBottomColor: t.colors.rowBorder },
  bodyPanel: { paddingHorizontal: t.space.card, paddingTop: t.space.md },
}));

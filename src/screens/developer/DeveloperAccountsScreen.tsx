import { FlashList, type FlashListRef } from '@shopify/flash-list';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { Platform, RefreshControl, View, type TextInputInstance } from 'react-native';

import { errorText, qk, useApi } from '@/api';
import type { AccountStudentRow, AccountTeacherRow } from '@/api/types';
import { LoadFailure, loadFailureOf } from '@/components/load-failure';
import { format, useI18n } from '@/i18n';
import { useAppNavigation, useRefetchOnFocus, type ScreenParams } from '@/navigation';
import { SectionTitleSwitch, ShellAppBar } from '@/screens/shell';
import { CredentialsSheet, invalidateStudents, useLatched, useNoticeScroll, type CreatedCredentials } from '@/screens/teacher/students';
import { useNowTick } from '@/services/clock';
import { usePullRefresh } from '@/services/query';
import { makeStyles, motion, useTheme } from '@/theme';
import { Button, Card, EmptyState, LoadingState, Notice, Panel, Panels, Screen, Text } from '@/ui';

import {
  accountChips,
  accountGroups,
  accountTriggerLabel,
  favoritesEmpty,
  initialAccountList,
  toAccountListQuery,
  withChoice,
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
import { ListToolbar } from '@/components/list-toolbar';

type PageNotice = { tone: 'success' | 'error'; text: string };

type Target = { id: string; name: string };

/** Route params of `developer.accounts` (`?activity=inactive`, 94 §4.3). */
export type DeveloperAccountsScreenProps = NonNullable<ScreenParams['developer.accounts']>;

/** The one sheet or dialog that is open; two modals are never on screen together. */
type Overlay =
  | { kind: 'create' }
  | { kind: 'credentials'; credentials: CreatedCredentials; role: AccountRole }
  | { kind: 'teacher'; teacher: AccountTeacherRow }
  | { kind: 'resetTeacher'; teacher: Target }
  | { kind: 'deleteTeacher'; teacher: AccountTeacherRow };

type Row = { kind: 'teacher'; teacher: AccountTeacherRow } | { kind: 'student'; student: AccountStudentRow };

/**
 * `developer.accounts` (91-sync-developer C1–C3, §3.1; 93-sync-developer C4; 94 R5; the site's
 * `/developer/accounts`): one list per tab — students or teachers — with the platform's one search pattern:
 * the search field (inside the tab), the «что показано» sheet (the tab, the students' scope — his favorites or
 * everyone —, the tab's filters, the order) and a removable chip for every filter in force. The server resolves
 * the scope (the favorites while he has any; a search covers everyone), searches, filters, sorts and cuts
 * portions of 30 («Показать ещё», up to 300). The header title switches «Аккаунты · Звонки». A student row
 * opens the student's card (its «⋯» holds the login, a password reset and deletion for the developer); its
 * star toggles the favorite. A teacher row opens a sheet with the password reset and deletion — his lessons
 * stay without a leader. «Новый аккаунт» is behind the header button on a phone and the panel next to the
 * list on a tablet. `?activity=inactive` (the statistics' link) opens the students with that filter.
 */
export function DeveloperAccountsScreen({ activity }: DeveloperAccountsScreenProps = {}) {
  const styles = useStyles();
  const theme = useTheme();
  const api = useApi();
  const queryClient = useQueryClient();
  const { dict, m } = useI18n();
  const t = dict.students.accounts;
  const d = dict.students.directory;
  const bar = dict.students.toolbar;
  const navigation = useAppNavigation();
  const listRef = useRef<FlashListRef<Row>>(null);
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
  // Stars toggled here, shown at once until the list has been read again (the site's optimistic star).
  const [starred, setStarred] = useState<ReadonlyMap<string, boolean>>(() => new Map());
  const [notice, setNotice] = useState<PageNotice | null>(null);
  const [overlay, setOverlay] = useState<Overlay | null>(null);
  // The sheet to open once the current one has finished closing.
  const queued = useRef<Overlay | null>(null);

  const query = toAccountListQuery(state);
  const accounts = useQuery({
    queryKey: qk('accounts', 'listAccounts', query),
    queryFn: () => api.accounts.listAccounts(query),
    // The previous rows stay (dimmed) while the new selection loads, like the site's `.shbz-list-results`.
    placeholderData: keepPreviousData,
  });
  const page = accounts.data;
  const failure = loadFailureOf(accounts);
  const switching = accounts.isPlaceholderData;
  useRefetchOnFocus([accounts]);

  /** Accounts changed: this list and every staff read that lists students or teachers' work. */
  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: qk('accounts') });
    invalidateStudents(queryClient);
  };

  const { refreshing, refresh } = usePullRefresh([accounts]);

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
    switchOverlay(action === 'resetPassword' ? { kind: 'resetTeacher', teacher: { id: teacher.id, name: teacher.name } } : { kind: 'deleteTeacher', teacher });
  };

  const dropStar = (id: string) =>
    setStarred((current) => {
      const next = new Map(current);
      next.delete(id);
      return next;
    });
  const favorite = useMutation({
    mutationFn: (input: { id: string; favorite: boolean }) => api.teacherStudents.setStudentFavorite(input.id, input.favorite),
    onMutate: (input) => setStarred((current) => new Map(current).set(input.id, input.favorite)),
    onError: (error, input) => {
      dropStar(input.id);
      announce({ tone: 'error', text: errorText(error, dict.students.favorites.failed) });
    },
    onSuccess: (_result, input) => {
      // The favorites scope and its count follow the star; so do the teachers' student reads.
      invalidateStudents(queryClient);
      void queryClient.invalidateQueries({ queryKey: qk('accounts') }).finally(() => dropStar(input.id));
    },
  });
  const toggleFavorite = (student: AccountStudentRow) => favorite.mutate({ id: student.id, favorite: !student.favorite });
  const openStudent = (student: AccountStudentRow) => navigation.open({ screen: 'teacher.student.about', studentId: student.id });

  // The heading must not flip while the credentials sheet plays its exit animation.
  const createdRole = useLatched(overlay?.kind === 'credentials' ? overlay.role : null);

  // The form of «Новый аккаунт» lives in the screen: a sheet on a phone, the panel next to the list on a tablet.
  const createForm = useCreateAccountForm({
    onCreated: (account, credentials) => {
      invalidate();
      const next: Overlay = { kind: 'credentials', credentials, role: account.role };
      // From the sheet: the credentials open once it has closed. From the tablet panel nothing is open.
      if (overlay?.kind === 'create') switchOverlay(next);
      else setOverlay(next);
    },
  });

  const rows: Row[] =
    page?.role === 'teachers'
      ? page.rows.map((teacher) => ({ kind: 'teacher', teacher }))
      : (page?.rows ?? []).map((student) => {
          const star = starred.get(student.id);
          return { kind: 'student', student: star === undefined ? student : { ...student, favorite: star } };
        });

  const chips = accountChips(state, dict.students);
  // The scope the server answered with (its default while nothing was picked); none on the teachers' tab.
  const resolvedScope = page && page.role === 'students' ? page.scope : null;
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
          onDismiss={() => setNotice(null)}
          dismissLabel={m.common.actions.close}
          testID="accounts-notice"
        />
      ) : null}
      {/* The list stays on screen when a refresh fails (offline): say so instead of replacing it. */}
      {accounts.isError && page ? (
        <Notice tone="error" text={errorText(accounts.error, m.common.errors.generic)} testID="accounts-refresh-error" />
      ) : null}
    </>
  );

  const toolbar = (
    <ListToolbar
      search={{
        value: state.q,
        onChange: (q) => setState((current) => withQuery(current, q)),
        placeholder: state.role === 'teachers' ? d.searchTeachers : d.searchStudents,
        accessibilityLabel: d.searchAria,
        clearLabel: dict.students.scope.reset,
      }}
      triggerLabel={accountTriggerLabel(state, resolvedScope, dict.students)}
      count={page && page.role === state.role ? page.found : null}
      panelTitle={d.panelTitle}
      groups={accountGroups(state, page?.counts ?? null, dict.students, resolvedScope)}
      onSelect={(key, value) => setState((current) => withChoice(current, key, value))}
      chips={chips}
      onRemoveChip={(key) => setState((current) => withoutChip(current, key))}
      onReset={() => setState(withoutFilters)}
      resetLabel={bar.resetAll}
      doneLabel={bar.done}
      removeChipLabel={bar.removeFilter}
      foundLabel={page && state.q.trim() ? format(bar.found, { n: page.found }) : null}
      testID="accounts-toolbar"
    />
  );

  // The head of the list: on a phone the banners scroll with it, on a tablet they stand above the panels.
  const listHeader = (
    <View style={[styles.listHeader, theme.tablet ? styles.listHeaderPanel : null]}>
      {theme.tablet ? null : notices}
      {toolbar}
    </View>
  );

  const manager = state.role === 'teachers' ? dict.students.teachersManager : dict.students.studentsManager;
  const filtered = chips.length > 0;
  const roleTotal = page ? page.counts[state.role] : 0;
  const noFavorites = page ? favoritesEmpty(state, resolvedScope, filtered, dict.students) : null;

  // Loading and failure live inside the list, under the same toolbar: the search never jumps.
  const body = (
    <View style={theme.tablet ? styles.bodyPanel : null}>
      {page ? (
        roleTotal === 0 ? (
          <EmptyState variant={theme.tablet ? 'plain' : 'panel'} title={manager.empty} testID="accounts-empty" />
        ) : noFavorites ? (
          <EmptyState variant={theme.tablet ? 'plain' : 'panel'} title={noFavorites.title} hint={noFavorites.hint} testID="accounts-favorites-empty" />
        ) : (
          <EmptyState
            variant={theme.tablet ? 'plain' : 'panel'}
            title={filtered ? bar.emptyTitle : manager.notFound}
            hint={filtered ? d.filteredEmptyHint : manager.notFoundHint}
            action={
              filtered ? (
                <Button label={bar.resetAll} variant="outline" onPress={() => setState(withoutFilters)} testID="accounts-empty-reset" />
              ) : undefined
            }
            testID="accounts-no-matches"
          />
        )
      ) : failure ? (
        <LoadFailure query={accounts} testID="accounts-error" />
      ) : (
        <LoadingState variant="list" count={6} accessibilityLabel={m.common.a11y.loading} testID="accounts-loading" />
      )}
    </View>
  );

  const footer =
    page && rows.length > 0 ? (
      <View style={[styles.footer, theme.tablet ? styles.footerPanel : null]}>
        <Text variant="small" color="textMuted" align="center" testID="accounts-shown">
          {format(dict.students.scope.shownOf, { shown: rows.length, total: page.found })}
        </Text>
        {page.nextShow !== null ? (
          <Button
            label={dict.students.scope.showMore}
            variant="outline"
            loading={switching}
            onPress={() => setState((current) => withMore(current, page.nextShow))}
            testID="accounts-more"
          />
        ) : page.found > rows.length ? (
          <Text variant="small" color="textMuted" align="center" testID="accounts-refine">
            {dict.students.scope.refineSearch}
          </Text>
        ) : null}
      </View>
    ) : null;

  const list = (
    <FlashList
      ref={listRef}
      data={rows}
      extraData={[now, switching, starred]}
      keyExtractor={(row) => (row.kind === 'teacher' ? `t:${row.teacher.id}` : `s:${row.student.id}`)}
      getItemType={(row) => row.kind}
      renderItem={({ item, index }) => {
        const first = index === 0;
        const last = index === rows.length - 1;
        return (
          <View style={switching ? styles.stale : null}>
            <ListSlice first={first} last={last} inCard={theme.tablet}>
              {item.kind === 'teacher' ? (
                <TeacherRow teacher={item.teacher} divider={!last} onPress={(teacher) => setOverlay({ kind: 'teacher', teacher })} />
              ) : (
                <StudentRow student={item.student} now={now} divider={!last} onPress={openStudent} onToggleFavorite={toggleFavorite} />
              )}
            </ListSlice>
          </View>
        );
      }}
      ListHeaderComponent={listHeader}
      ListEmptyComponent={body}
      ListFooterComponent={footer}
      contentContainerStyle={theme.tablet ? styles.panelContent : styles.listContent}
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
    <Screen
      testID="developer-accounts-screen"
      header={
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
      }
      bottomInset={false}
      scroll={false}
      padded={theme.tablet}
      maxWidth="full"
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

      <CreateAccountSheet visible={overlay?.kind === 'create'} form={createForm} onClose={closeOverlay} onClosed={openQueued} />
      <CredentialsSheet
        credentials={overlay?.kind === 'credentials' ? overlay.credentials : null}
        title={
          createdRole === 'TEACHER' ? dict.students.actions.createAccount.teacherCreated : dict.students.actions.createAccount.studentCreated
        }
        onDone={() => {
          const role = overlay?.kind === 'credentials' ? overlay.role : 'STUDENT';
          closeOverlay();
          // The new account must be on screen with the banner: its tab opens.
          setState((current) => withRole(current, role === 'TEACHER' ? 'teachers' : 'students'));
          announce({ tone: 'success', text: role === 'TEACHER' ? t.notices.teacherCreated : t.notices.studentCreated });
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
        onDone={() => {
          closeOverlay();
          announce({ tone: 'success', text: t.notices.teacherPasswordReset });
        }}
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

    </Screen>
  );
}

const useStyles = makeStyles((t) => ({
  // Phone: the list is the page.
  listContent: { paddingHorizontal: t.space.gutter, paddingBottom: t.space.pageBottom },
  listHeader: { gap: t.space.md, paddingBottom: t.space.md },
  // Rows of the previous selection, while the new one loads.
  stale: { opacity: 0.55 },
  footer: { gap: t.space.md, paddingTop: t.space.md },
  footerPanel: { paddingHorizontal: t.space.card, paddingBottom: t.space.card },
  // Tablet: the list is the content of the left panel, a card that runs down to the dock.
  listPanel: { flex: 3, minWidth: 0, minHeight: 0, overflow: 'hidden' },
  panelContent: { paddingBottom: t.space.lg },
  listHeaderPanel: { paddingHorizontal: t.space.card, paddingTop: t.space.card },
  bodyPanel: { paddingHorizontal: t.space.card, paddingTop: t.space.md },
}));

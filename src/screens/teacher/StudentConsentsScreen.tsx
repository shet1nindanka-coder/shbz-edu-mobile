import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { View, type ScrollViewInstance } from 'react-native';

import { errorText, qk, useApi } from '@/api';
import type { ConsentListQuery, StudentConsentRow, StudentConsentsPage } from '@/api/types';
import { useChosenRow } from '@/components/chosen-row';
import { useListPage } from '@/components/list-portions';
import { ListToolbar } from '@/components/list-toolbar';
import { LoadFailure, isLoadFailed, refreshFailureOf } from '@/components/load-failure';
import { useSeenRows } from '@/components/stable-list';
import { format, useI18n } from '@/i18n';
import { useRefetchOnFocus, useScreenFocused } from '@/navigation';
import { useCurrentUser, useHintsEnabled } from '@/providers';
import { DetailAppBar, useBackTitle } from '@/screens/shell';
import { useNowTick } from '@/services/clock';
import { usePullRefresh } from '@/services/query';
import { makeStyles, useTheme } from '@/theme';
import { Button, EmptyState, ListCard, LoadingState, Notice, Panel, Panels, Screen } from '@/ui';

import { ConsentPanel } from './consents/consent-panel';
import { ConsentRow } from './consents/consent-row';
import { ConsentSheet } from './consents/consent-sheet';
import { ListFooter } from './students/list-footer';
import {
  INITIAL_STUDENT_LIST,
  consentGroups,
  studentChips,
  studentFoundLabel,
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
} from './students/list-state';
import { useLatched } from './students/use-latched';

const NO_ROWS: readonly StudentConsentRow[] = [];
const rowKey = (row: StudentConsentRow) => row.id;

/**
 * `teacher.consents` — «Согласия родителей» (100 §6.4; the site's `/teacher/students/consents`, of the developer `/developer/students/consents`): whom of
 * the parents to write to and who has answered. It opens on the favourites and the students of the lessons of the week, as «Звонки» does; anybody else
 * is found by a search or on «Все ученики»; a developer begins with everybody. «Без нейросети» leaves those whose work the teacher checks himself. First come those it is time to write to — remind, not sent —, then who is waited for, then who has
 * answered. A row stays where it was until the page is left: after «Отправить ссылку» the next one must not come under the finger.
 *
 * A phone opens a row as a sheet, a tablet has the panel beside the list: the state as a whole, the message the parent gets, one button. To turn the AI
 * off for a student or to cancel an answer is on his card, which the panel leads to.
 */
export function StudentConsentsScreen() {
  const styles = useStyles();
  const theme = useTheme();
  const api = useApi();
  const { dict, m } = useI18n();
  const hintsOn = useHintsEnabled();
  const focused = useScreenFocused();
  const backTitle = useBackTitle();
  const now = useNowTick(60_000);
  const t = dict.consent.teacher;
  const s = dict.students;
  const panels = theme.tablet;

  // A developer answers for the whole school: of his own stars he was shown five of forty-five (round 9).
  const isDeveloper = useCurrentUser().role === 'DEVELOPER';
  const [state, setState] = useState<StudentListState>(isDeveloper ? { ...INITIAL_STUDENT_LIST, scope: 'all' } : INITIAL_STUDENT_LIST);
  // The student opened last, and the one whose sheet was closed since: a wide window still shows him, the next narrow one does not open it again.
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [closedId, setClosedId] = useState<string | null>(null);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const chosen = useChosenRow(pickedId, scrollRef, scrollRef);

  const { scope, q, show } = toStudentListQuery(state);
  const ai = state.ai ?? undefined;
  const query: ConsentListQuery = { scope, q, show, ai };
  const consents = useQuery({
    queryKey: qk('consent', 'listStudentConsents', query),
    queryFn: () => api.consent.listStudentConsents(query),
    placeholderData: keepPreviousData,
  });
  // Whom the counter counts does not change with a search: «1 из 1» over the one who was found read as «everybody has answered». The list without the
  // search is the entry the page was opened with; while one searches it is read again with every answer of a parent, as the list is.
  // So it is under a filter.
  const narrowed = q !== undefined || ai !== undefined;
  const wholeQuery: ConsentListQuery = { scope };
  const whole = useQuery({
    queryKey: qk('consent', 'listStudentConsents', wholeQuery),
    queryFn: () => api.consent.listStudentConsents(wholeQuery),
    enabled: narrowed,
  });
  useRefetchOnFocus([consents]);
  const { refreshing, refresh } = usePullRefresh([consents, narrowed && whole]);

  // A return to the page is a new list, as on «Звонки».
  const [visit, setVisit] = useState(0);
  const [wasFocused, setWasFocused] = useState(focused);
  if (focused !== wasFocused) {
    setWasFocused(focused);
    if (focused) setVisit((current) => current + 1);
  }
  const portion = useListPage(consents, [visit, scope ?? '', q ?? '', ai ?? ''].join('|'));
  const { page, switching } = portion;
  const [counted, setCounted] = useState<StudentConsentsPage | null>(null);
  // While the answer without the filter is on its way, the rows are still those with it.
  const known = narrowed ? whole.data : page?.query === '' && !switching ? page : undefined;
  if (known && known !== counted) setCounted(known);
  const head = known ?? counted ?? page;
  const { rows: seen } = useSeenRows(page?.students ?? NO_ROWS, rowKey, `${portion.question}|${page?.scope ?? ''}`);
  const rows = page ? seen : undefined;

  const liveRow = (id: string | null) => (id === null ? null : (rows?.find((row) => row.id === id) ?? null));
  const selected = panels ? (liveRow(pickedId) ?? rows?.[0] ?? null) : null;
  const emptyText = studentListEmpty(state, page?.scope ?? null, s);
  // A search that finds nobody leaves the student who was there, or the search field would stretch over the whole window under the letters.
  const lastSelected = useLatched(selected);
  const beside = selected ?? (emptyText ? lastSelected : null);
  const open = (row: StudentConsentRow) => {
    chosen.unmark();
    setPickedId(row.id);
    setClosedId(null);
  };

  const list = (rows ?? []).map((row, index, all) => (
    <ConsentRow
      key={row.id}
      row={row}
      now={now}
      selected={panels ? row.id === selected?.id : row.id === chosen.markedId}
      panel={panels}
      divider={index < all.length - 1}
      onPress={open}
      rowRef={row.id === chosen.rowId ? chosen.rowRef : undefined}
    />
  ));

  const scopeOptions = { scopes: true, favoritesLabel: s.scope.favoritesWithLessons };
  const resolvedScope = page?.scope ?? null;
  const groups = consentGroups(state, resolvedScope, page?.counts ?? null, s, m.teacher.consents.filter, scopeOptions);
  const toolbar = (
    <ListToolbar
      search={{
        value: state.q,
        onChange: (text) => setState((current) => withStudentQuery(current, text)),
        placeholder: s.toolbar.searchPlaceholder,
        accessibilityLabel: s.scope.searchAria,
        clearLabel: s.scope.reset,
      }}
      triggerLabel={studentTriggerLabel(resolvedScope, s, scopeOptions, s.scope.all)}
      triggerShort={resolvedScope === 'favorites' ? m.calls.scopeShort : undefined}
      count={studentTriggerCount(state, resolvedScope, page?.counts ?? null)}
      panelTitle={s.toolbar.panelTitle}
      groups={groups}
      onSelect={(key, value) => setState((current) => withStudentChoice(current, key, value))}
      chips={studentChips(groups, page?.total ?? null)}
      onRemoveChip={(key) => setState((current) => withoutStudentChip(current, key))}
      onReset={() => setState(withoutStudentFilters)}
      resetLabel={s.toolbar.resetAll}
      doneLabel={s.toolbar.done}
      removeChipLabel={s.toolbar.removeFilter}
      foundLabel={studentFoundLabel(state, page?.total ?? null, s)}
      testID="consents-toolbar"
    />
  );

  // «5 из 9» was read as «all» (the site's testers): whose list it is the button right under the counter says, with the same nine. The sentence about it
  // took two lines over every list (round 9); it stands at the row that leads here, and it is spoken with the counter.
  const counter = head && head.total > 0 ? format(t.counter, { n: head.answered, total: head.total }) : undefined;
  const scopeText = head && head.scope === 'favorites' && head.counts.all > head.total ? format(t.counterScope, { all: head.counts.all }) : null;

  const placeholder = rows ? (
    <EmptyState
      variant={panels ? 'plain' : 'panel'}
      title={emptyText?.title ?? t.empty}
      hint={hintsOn ? (emptyText?.hint ?? undefined) : undefined}
      action={state.ai && q === undefined ? <Button label={s.toolbar.resetAll} variant="outline" onPress={() => setState(withoutStudentFilters)} testID="consents-empty-reset" /> : undefined}
      testID="consents-empty"
    />
  ) : isLoadFailed(consents) ? (
    <LoadFailure query={consents} testID="consents-error" />
  ) : (
    <LoadingState variant="list" count={6} accessibilityLabel={m.common.a11y.loading} testID="consents-loading" />
  );

  const footer =
    page && rows && rows.length > 0 ? (
      <ListFooter
        shown={rows.length}
        total={page.total}
        nextShow={page.nextShow}
        loading={portion.growing && state.show === page.nextShow}
        failure={portion.growFailure}
        onMore={() => {
          if (portion.growFailure) void consents.refetch();
          else setState((current) => withMoreStudents(current, page.nextShow));
        }}
        testID="consents"
      />
    ) : null;
  const refreshFailure = page && !portion.growFailure ? refreshFailureOf(consents) : null;
  const notice = refreshFailure ? <Notice tone="error" text={errorText(refreshFailure.error, m.common.errors.generic)} testID="consents-refresh-error" /> : null;
  const filled = list.length > 0;

  const header = (
    <DetailAppBar
      title={t.title}
      subtitle={counter}
      subtitleSpoken={counter && scopeText ? `${counter}. ${scopeText}` : undefined}
      backTitle={backTitle}
      testID="consents-app-bar"
    />
  );

  return (
    <>
      {panels ? (
        <Screen testID="student-consents-screen" header={header} scroll={false} maxWidth="full">
          <Panels testID="consents-panels">
            <Panel edges weight={3} padded={false} scrollRef={scrollRef} refreshing={refreshing} onRefresh={refresh} testID="consents-list">
              <View style={styles.panelHead}>
                {notice}
                {toolbar}
              </View>
              {filled ? (
                <>
                  <View style={switching ? styles.stale : null}>{list}</View>
                  {footer}
                </>
              ) : (
                <View style={styles.panelBody}>{placeholder}</View>
              )}
            </Panel>
            {beside ? (
              <ConsentPanel key={beside.id} weight={2} row={beside} now={now} />
            ) : rows || isLoadFailed(consents) ? null : (
              // The place of the panel while the list loads: the first one does not shrink when it arrives.
              <Panel weight={2}>
                <LoadingState variant="list" count={3} accessibilityLabel={m.common.a11y.loading} />
              </Panel>
            )}
          </Panels>
        </Screen>
      ) : (
        <Screen testID="student-consents-screen" header={header} scrollRef={scrollRef} maxWidth="full" onRefresh={refresh} refreshing={refreshing}>
          {notice}
          {toolbar}
          {filled ? (
            <>
              <View style={switching ? styles.stale : null}>
                <ListCard testID="consents-list">{list}</ListCard>
              </View>
              {footer}
            </>
          ) : (
            placeholder
          )}
        </Screen>
      )}
      <ConsentSheet row={panels || pickedId === closedId ? null : liveRow(pickedId)} now={now} onClose={() => setClosedId(pickedId)} />
    </>
  );
}

const useStyles = makeStyles((t) => ({
  panelHead: { gap: t.space.md, paddingHorizontal: t.space.card, paddingTop: t.space.lg, paddingBottom: t.space.xs },
  panelBody: { paddingHorizontal: t.space.card, paddingTop: t.space.md },
  // The rows of the previous selection while the new one loads.
  stale: { opacity: 0.55 },
}));

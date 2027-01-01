import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { View, type ScrollViewInstance } from 'react-native';

import { errorText, qk, useApi } from '@/api';
import type { HomeworkPlanListItem } from '@/api/types';
import { useChosenRow } from '@/components/chosen-row';
import { DisclosureRow } from '@/components/disclosure-row';
import { useListPage } from '@/components/list-portions';
import { LoadFailure, isWaitingForNetwork, refreshFailureOf } from '@/components/load-failure';
import { useSelectingPoll } from '@/components/selecting-poll';
import { FOLDED_LIST_STEP, nextFoldedShow } from '@/domain/folded-list';
import { format, useI18n } from '@/i18n';
import { useAppNavigation, useRefetchOnFocus } from '@/navigation';
import { SectionTitleSwitch, ShellAppBar } from '@/screens/shell';
import { useNowTick } from '@/services/clock';
import { usePullRefresh } from '@/services/query';
import { makeStyles, useTheme } from '@/theme';
import { Button, EmptyState, ListCard, LoadingState, Notice, Panel, Panels, Screen } from '@/ui';

import { BegunHomework, useBegunHomework } from './drafts/begun-homework';
import { DraftPreview } from './drafts/draft-preview';
import { DraftRow } from './drafts/draft-row';
import { DraftSummary } from './drafts/draft-summary';
import { issuedPortion } from './drafts/drafts-logic';
import { PartFailure } from './shared/part-failure';

/** One question to the server, whatever portions it is asked with: `useListPage` keeps the last answer to it. */
const LIST = 'drafts';

/**
 * `planner.drafts` (98 §3.5, §3.7; 97-sync-staff §2.8): the second page of «Занятия · Черновики ДЗ» — the homework that is prepared
 * and not issued to everybody yet, newest first. Drafts issued to everybody are over: they stand folded behind «Выданные
 * (3)» and are read only when it is opened. Both come in portions of 30; a portion that did not come says so in its own
 * place. «Новое ДЗ» is the header's button, and a homework that was begun there and not made is the first thing under it. A phone opens the draft on a tap; a tablet shows it in the panel next to the list — for whom it
 * is and with which numbers (`DraftPreview`) —, and a press on the row that is shown already opens it.
 */
export function PlannerDraftsScreen() {
  const styles = useStyles();
  const theme = useTheme();
  const api = useApi();
  const navigation = useAppNavigation();
  const { dict, m } = useI18n();
  const t = dict.planner.homeworkPlans.list;

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draftsShown, setDraftsShown] = useState(FOLDED_LIST_STEP);
  // `null` until the teacher presses «Выданные»: folded, or open by itself on an otherwise empty tablet.
  const [issuedChosen, setIssuedChosen] = useState<number | null>(null);
  // The section that was opened or grown last: the portion on its way (or lost) is spoken of there.
  const [grown, setGrown] = useState<'drafts' | 'issued'>('issued');
  // Known from the last answer: a tablet with nothing prepared opens the issued ones by itself (`issuedPortion`).
  const [onlyIssued, setOnlyIssued] = useState(false);
  const issuedShown = issuedPortion(issuedChosen, theme.tablet, onlyIssued);
  const show = { drafts: draftsShown, issued: issuedShown };

  // The "issued" counters move while a board is open elsewhere, so the list is re-read on every visit. Another portion
  // keeps the rows that are on the screen until it arrives.
  const query = useQuery({
    queryKey: qk('planner', 'listHomeworkPlans', show),
    queryFn: () => api.planner.listHomeworkPlans(show),
    refetchOnMount: 'always',
    placeholderData: keepPreviousData,
  });
  // A tab root stays mounted: `refetchOnMount` covers the first visit only, so a list that went stale
  // while another tab or a board was open is re-read on the way back (00 §2.3 "refetch on focus").
  useRefetchOnFocus([query]);
  const portion = useListPage(query, LIST);
  const data = portion.page;
  useSelectingPoll(
    [...(data?.drafts ?? []), ...(data?.issued ?? [])].filter((plan) => plan.pendingCount > 0).map((plan) => plan.id),
    query.refetch,
  );
  const nothingPrepared = data !== undefined && data.draftsTotal === 0 && data.issuedTotal > 0;
  if (data && nothingPrepared !== onlyIssued) setOnlyIssued(nothingPrepared);

  const { refreshing, refresh } = usePullRefresh([query]);
  // The deadline captions («до пятницы», «просрочено 2 дня») are counted from it.
  const now = useNowTick(60_000);

  const open = (plan: HomeworkPlanListItem) => navigation.open({ screen: 'planner.draftBoard', planId: plan.id });
  const drafts = data?.drafts ?? [];
  const issued = issuedShown > 0 ? (data?.issued ?? []) : [];
  // The tablet panel shows the tapped draft, or the newest one.
  const listed = [...drafts, ...issued];
  const picked = listed.find((plan) => plan.id === selectedId) ?? null;
  const selected = theme.tablet ? (picked ?? listed[0] ?? null) : null;
  const listRef = useRef<ScrollViewInstance>(null);
  const chosen = useChosenRow(picked?.id ?? null, listRef, listRef);
  /** The row whose panel stands beside the list, or stood there before the window became narrow. */
  const filledId = theme.tablet ? (selected?.id ?? null) : chosen.markedId;
  const pressRow = (plan: HomeworkPlanListItem) => {
    // Remembered in a narrow window too: the panel of the next one shows the draft he was in.
    chosen.unmark();
    setSelectedId(plan.id);
    if (!theme.tablet || plan.id === selected?.id) open(plan);
  };

  const rowsOf = (plans: readonly HomeworkPlanListItem[]) =>
    plans.map((plan, index) => (
      <View key={plan.id} ref={chosen.rowId === plan.id ? chosen.rowRef : undefined} collapsable={false}>
        <DraftRow plan={plan} now={now} selected={filledId === plan.id} divider={index < plans.length - 1} onPress={pressRow} />
      </View>
    ));

  const growing = (section: 'drafts' | 'issued') => grown === section && portion.growing;
  const growFailure = (section: 'drafts' | 'issued') => (grown === section ? portion.growFailure : null);
  /** The end of a section that has more than it shows: «Показать ещё», its spinner, or why the portion did not come. */
  const moreOf = (section: 'drafts' | 'issued') => {
    const failure = growFailure(section);
    const inPanel = theme.tablet ? styles.moreInPanel : undefined;
    if (failure) return <PartFailure error={failure.error} onRetry={() => void query.refetch()} style={inPanel} testID={`drafts-${section}-error`} />;
    const next = section === 'drafts' ? nextFoldedShow(draftsShown, data?.draftsTotal ?? 0) : nextFoldedShow(issuedShown, data?.issuedTotal ?? 0);
    if (next === null && !growing(section)) return null;
    return (
      <Button
        variant="outline"
        label={dict.students.scope.showMore}
        loading={growing(section)}
        onPress={() => {
          if (next === null) return;
          setGrown(section);
          if (section === 'drafts') setDraftsShown(next);
          else setIssuedChosen(next);
        }}
        style={inPanel}
        testID={`drafts-${section}-more`}
      />
    );
  };
  /** Under the toggle: the spinner of the first portion is the toggle's own. */
  const issuedEnd = issuedShown > 0 && (issued.length > 0 || growFailure('issued')) ? moreOf('issued') : null;

  // «Выданные (3)» — the total, not what is shown: folded, it is the only thing said about them.
  const issuedToggle =
    data && data.issuedTotal > 0 ? (
      <DisclosureRow
        label={format(t.issuedPlans, { n: data.issuedTotal })}
        expanded={issuedShown > 0}
        busy={issuedShown > 0 && issued.length === 0 && growing('issued')}
        onToggle={() => {
          setGrown(issuedShown > 0 ? 'drafts' : 'issued');
          setIssuedChosen(issuedShown > 0 ? 0 : FOLDED_LIST_STEP);
        }}
        testID="drafts-issued-toggle"
      />
    ) : null;

  // Not a hint: a teacher who has issued a homework from the card of a student looks for it here, and doubted that it was issued. With
  // «Выданные (3)» on the page the place is not empty, and what stands there needs no words.
  const begun = useBegunHomework();
  const begunCard = begun ? <BegunHomework onContinue={(studentId) => navigation.open({ screen: 'planner.draftNew', studentId })} testID="drafts-begun" /> : null;
  const empty = data?.draftsTotal === 0 && data.issuedTotal === 0 && !begun ? <EmptyState title={m.planner.drafts.emptyWhere} testID="drafts-empty" /> : null;

  const stale = portion.growFailure ? null : refreshFailureOf(query);

  const body = !data ? (
    query.isError || isWaitingForNetwork(query) ? (
      <LoadFailure query={query} testID="drafts-error" />
    ) : (
      <LoadingState variant="list" count={5} accessibilityLabel={m.common.a11y.loading} testID="drafts-loading" />
    )
  ) : theme.tablet && listed.length > 0 ? (
    <Panels testID="drafts-list">
      <Panel weight={3} padded={false} contentStyle={styles.listPanel} scrollRef={listRef}>
        {begunCard ? <View style={styles.begunInPanel}>{begunCard}</View> : null}
        {drafts.length > 0 ? <View accessibilityLabel={dict.planner.lessonsSection.drafts}>{rowsOf(drafts)}</View> : null}
        {drafts.length > 0 ? moreOf('drafts') : null}
        {issuedToggle ? (
          <View>
            <View style={styles.panelToggle}>{issuedToggle}</View>
            {rowsOf(issued)}
            {issuedEnd}
          </View>
        ) : null}
      </Panel>
      <Panel weight={2} padded={false} edges header={selected ? <DraftSummary plan={selected} now={now} onOpen={() => open(selected)} /> : undefined}>
        {selected ? <DraftPreview key={selected.id} plan={selected} now={now} onOpen={() => open(selected)} /> : null}
      </Panel>
    </Panels>
  ) : (
    <View style={styles.sections}>
      {begunCard}
      {empty}
      {drafts.length > 0 ? (
        <View style={styles.section}>
          <ListCard accessibilityLabel={dict.planner.lessonsSection.drafts} testID="drafts-list">
            {rowsOf(drafts)}
          </ListCard>
          {moreOf('drafts')}
        </View>
      ) : null}
      {issuedToggle ? (
        <View style={styles.section}>
          <View style={styles.toggle}>{issuedToggle}</View>
          {issued.length > 0 ? <ListCard testID="drafts-issued">{rowsOf(issued)}</ListCard> : null}
          {issuedEnd}
        </View>
      ) : null}
    </View>
  );

  return (
    <Screen
      testID="planner-drafts-screen"
      header={
        <ShellAppBar
          titleNode={<SectionTitleSwitch active="planner.drafts" />}
          aside={
            <Button
              label={dict.planner.homeworkPlans.new.title}
              accessibilityHint={t.composeHint}
              leftIcon="plus"
              onPress={() => navigation.open({ screen: 'planner.draftNew' })}
              testID="drafts-new"
            />
          }
        />
      }
      bottomInset={false}
      scroll={!theme.tablet}
      maxWidth="full"
      scrollRef={listRef}
      onRefresh={refresh}
      refreshing={refreshing}
    >
      {/* Cached drafts stay on screen when a refresh fails: say so instead of replacing them. */}
      {stale && data ? <Notice tone="error" text={errorText(stale.error, m.common.errors.generic)} testID="drafts-refresh-error" /> : null}
      {body}
    </Screen>
  );
}

const useStyles = makeStyles((t) => ({
  sections: { gap: t.space.block },
  section: { gap: t.space.xs },
  listPanel: { paddingVertical: t.space.sm, gap: t.space.xs },
  panelToggle: { paddingHorizontal: t.space.card },
  toggle: { paddingHorizontal: t.space.xxs },
  // The same hairline as between the rows under it.
  begunInPanel: { borderBottomWidth: t.borders.hairline, borderBottomColor: t.colors.rowBorder },
  moreInPanel: { marginHorizontal: t.space.card, marginTop: t.space.sm },
}));

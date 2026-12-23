import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';

import { errorText, qk, useApi } from '@/api';
import type { HomeworkPlanListItem } from '@/api/types';
import { LoadFailure, isWaitingForNetwork, refreshFailureOf } from '@/components/load-failure';
import { FOLDED_LIST_MAX } from '@/domain/folded-list';
import { useI18n } from '@/i18n';
import { useAppNavigation, useRefetchOnFocus } from '@/navigation';
import { SectionTitleSwitch, ShellAppBar } from '@/screens/shell';
import { useNowTick } from '@/services/clock';
import { usePullRefresh } from '@/services/query';
import { makeStyles, useTheme } from '@/theme';
import { Button, EmptyState, ListCard, LoadingState, Notice, Panel, Panels, Screen } from '@/ui';

import { DraftRow } from './drafts/draft-row';
import { DraftSummary } from './drafts/draft-summary';
import { sortDrafts } from './drafts/drafts-logic';

/**
 * SYNC-TODO(planner): portions of 30, the issued ones folded under «Выданные (N)», «Новое ДЗ» in the header, the rows of
 * 98 §3.5 (97-sync-staff §2.8). Until then the list holds everything, as it did.
 */
const SHOW = { drafts: FOLDED_LIST_MAX, issued: FOLDED_LIST_MAX };

/**
 * `planner.drafts` (docs/spec/05-teacher-lessons-plans.md §1.5): the second segment of the teacher's
 * «занятия» section — every AI homework draft as a row, newest first. There is deliberately no "create"
 * entry here: a draft is started from a lesson board or a student (90-addendum-2 N1). A phone
 * opens the draft's board on a tap; a tablet shows the tapped draft in the panel next to the list.
 */
export function PlannerDraftsScreen() {
  const styles = useStyles();
  const theme = useTheme();
  const api = useApi();
  const navigation = useAppNavigation();
  const { dict, m } = useI18n();
  const t = dict.planner.homeworkPlans.list;

  const [selectedId, setSelectedId] = useState<string | null>(null);

  // The "assigned" counters move while a board is open elsewhere, so the list is re-read on every visit.
  const drafts = useQuery({ queryKey: qk('planner', 'listHomeworkPlans', SHOW), queryFn: () => api.planner.listHomeworkPlans(SHOW), refetchOnMount: 'always' });
  // A tab root stays mounted: `refetchOnMount` covers the first visit only, so a list that went stale
  // while another tab or a board was open is re-read on the way back (00 §2.3 "refetch on focus").
  useRefetchOnFocus([drafts]);
  const data = drafts.data;
  const stale = refreshFailureOf(drafts);
  const plans = useMemo(() => (data ? sortDrafts([...data.drafts, ...data.issued]) : []), [data]);

  const { refreshing, refresh } = usePullRefresh([drafts]);
  // The deadline captions («до пятницы», «просрочено 2 дня») are counted from it.
  const now = useNowTick(60_000);

  const open = (plan: HomeworkPlanListItem) => navigation.open({ screen: 'planner.draftBoard', planId: plan.id });
  // The tablet panel shows the tapped draft, or the newest one.
  const selected = theme.tablet ? (plans.find((plan) => plan.id === selectedId) ?? plans[0] ?? null) : null;
  const pressRow = theme.tablet ? (plan: HomeworkPlanListItem) => setSelectedId(plan.id) : open;

  const rows = plans.map((plan, index) => (
    <DraftRow key={plan.id} plan={plan} now={now} selected={selected?.id === plan.id} divider={index < plans.length - 1} onPress={pressRow} />
  ));

  return (
    <Screen
      testID="planner-drafts-screen"
      header={<ShellAppBar titleNode={<SectionTitleSwitch active="planner.drafts" />} />}
      bottomInset={false}
      scroll={!theme.tablet}
      maxWidth="full"
      onRefresh={refresh}
      refreshing={refreshing}
    >
      {/* Cached drafts stay on screen when a refresh fails (offline): say so instead of replacing them. */}
      {stale && data ? <Notice tone="error" text={errorText(stale.error, m.common.errors.generic)} testID="drafts-refresh-error" /> : null}

      {!data ? (
        drafts.isError || isWaitingForNetwork(drafts) ? (
          <LoadFailure query={drafts} testID="drafts-error" />
        ) : (
          <LoadingState variant="list" count={5} accessibilityLabel={m.common.a11y.loading} testID="drafts-loading" />
        )
      ) : plans.length === 0 ? (
        // One line: a draft is started from a lesson board, a group or a student, not here.
        <EmptyState title={t.emptyTitle} testID="drafts-empty" />
      ) : theme.tablet ? (
        <Panels testID="drafts-list">
          <Panel weight={3} padded={false} contentStyle={styles.listPanel}>
            {rows}
          </Panel>
          <Panel
            weight={2}
            footer={selected ? <Button label={dict.planner.common.open} rightIcon="forward" fullWidth onPress={() => open(selected)} testID="draft-summary-open" /> : undefined}
          >
            {selected ? <DraftSummary plan={selected} now={now} /> : null}
          </Panel>
        </Panels>
      ) : (
        <ListCard testID="drafts-list">{rows}</ListCard>
      )}
    </Screen>
  );
}

const useStyles = makeStyles((t) => ({
  listPanel: { gap: 0, paddingVertical: t.space.sm },
}));

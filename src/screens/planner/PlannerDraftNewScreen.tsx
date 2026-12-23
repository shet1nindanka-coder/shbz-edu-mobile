import { useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';

import { errorText, isNotFoundError, qk, useApi } from '@/api';
import { LoadFailure, isWaitingForNetwork, refreshFailureOf } from '@/components/load-failure';
import { useI18n } from '@/i18n';
import type { ScreenParams } from '@/navigation';
import { DetailAppBar, NotFoundScreen } from '@/screens/shell';
import { useTheme } from '@/theme';
import { EmptyState, LoadingState, Notice, Screen } from '@/ui';

import { DraftForm } from './drafts/draft-form';
import { draftSourceKey, draftSourceOf, type DraftSource } from './drafts/drafts-logic';

/** Route params of `planner.draftNew` (docs/spec/00-unified-contract.md §3; `ScreenParams` in src/navigation/routes.ts). */
export type PlannerDraftNewScreenProps = ScreenParams['planner.draftNew'];

/**
 * `planner.draftNew` (docs/spec/05-teacher-lessons-plans.md §1.6): a new AI homework draft for the
 * participants of a lesson (`lessonId`, optionally narrowed to one `studentId`) or for one student. Without
 * either the site answers 404 — so does the app.
 */
export function PlannerDraftNewScreen({ lessonId, studentId }: PlannerDraftNewScreenProps) {
  const source = draftSourceOf({ lessonId, studentId });
  if (!source) return <NotFoundScreen />;
  // A different source is a different form: its fields must not survive the change.
  return <DraftNew key={draftSourceKey(source)} source={source} />;
}

function DraftNew({ source }: { source: DraftSource }) {
  const theme = useTheme();
  const api = useApi();
  const { dict, m } = useI18n();
  const t = dict.planner.homeworkPlans.new;

  const form = useQuery({
    queryKey: qk('planner', 'getHomeworkPlanNewForm', source),
    queryFn: () => api.planner.getHomeworkPlanNewForm(source),
    // The members must be current when a draft is created.
    refetchOnMount: 'always',
  });
  const data = form.data;

  // Whom or what the homework is for — a student, «По итогам занятия «…»» — is the line under the
  // title; the form adds its main button to the header on a tablet. The line is kept empty while it is on its way, or
  // the header would grow by it when the form arrives.
  const loadFailed = form.isError || isWaitingForNetwork(form);
  const header = (aside?: ReactNode) => (
    <DetailAppBar
      title={t.title}
      // SYNC-TODO(planner): the chooser, the student in the field, the numbers picked by hand (97-sync-staff §2.6).
      subtitle={data ? (data.kicker ?? data.members[0]?.name) : loadFailed ? undefined : '\u00a0'}
      backTitle={m.shell.tabs.lessons}
      aside={aside}
      testID="draft-new-app-bar"
    />
  );

  // On a tablet the form takes the whole width: the header stands there from the first frame.
  const column = theme.tablet ? 'full' : undefined;

  if (!data) {
    // `404 lessonNotFound` / `studentNotFound`: the source is gone.
    if (form.isError && isNotFoundError(form.error)) return <NotFoundScreen description={errorText(form.error, dict.shells.notFoundDescription)} />;
    return (
      <Screen testID="planner-draft-new-screen" header={header()} maxWidth={column}>
        {loadFailed ? (
          <LoadFailure query={form} testID="draft-new-error-state" />
        ) : (
          <LoadingState variant="cards" count={2} accessibilityLabel={m.common.a11y.loading} testID="draft-new-loading" />
        )}
      </Screen>
    );
  }

  if (data.members.length === 0) {
    // A group without students: nobody to assign to, so no form.
    return (
      <Screen testID="planner-draft-new-screen" header={header()} maxWidth={column}>
        <EmptyState title={t.nobody} testID="draft-new-nobody" />
      </Screen>
    );
  }

  const stale = refreshFailureOf(form);
  return (
    <DraftForm
      form={data}
      header={header}
      top={stale ? <Notice tone="error" text={errorText(stale.error, m.common.errors.generic)} testID="draft-new-refresh-error" /> : undefined}
    />
  );
}

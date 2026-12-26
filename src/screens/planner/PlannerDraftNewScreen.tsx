import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

import { errorText, isNotFoundError, qk, useApi } from '@/api';
import { LoadFailure, isWaitingForNetwork, refreshFailureOf } from '@/components/load-failure';
import { useI18n } from '@/i18n';
import { useAppNavigation, type ScreenParams } from '@/navigation';
import { DetailAppBar, NotFoundScreen, useBackTitle } from '@/screens/shell';
import { peekDraftSeed, takeDraftSeed, type HomeworkDraftSeed } from '@/services/homework-memory';
import { useTheme } from '@/theme';
import { EmptyState, LoadingState, Notice, Screen } from '@/ui';

import { DraftForm } from './drafts/draft-form';
import { draftFormStart, draftSourceKey, draftSourceOf, type DraftSource } from './drafts/drafts-logic';
import { TargetChooser } from './lessons/target-chooser';

/** Route params of `planner.draftNew` (docs/spec/98-sync-contract.md §5.1; `ScreenParams` in src/navigation/routes.ts). */
export type PlannerDraftNewScreenProps = ScreenParams['planner.draftNew'];

/**
 * «Новое ДЗ» (`planner.draftNew`, 97-sync-staff §2.6), built from the parts of «Новое занятие». From «Черновики ДЗ» it opens on
 * the student chooser; with a student — from his card, or just chosen — on the form; with a lesson («Выдать ДЗ по
 * итогам», optionally narrowed to one student) on the form for its participants. Choosing and «Сменить» set the params of
 * this very screen, so "back" always leaves it.
 *
 * Another screen may lay down how the form begins («Такое же ещё ученику»): the page takes it when it opens and keeps it for as
 * long as it is open, so it survives the choice of the student and never turns up in the next homework.
 */
export function PlannerDraftNewScreen({ lessonId, studentId }: PlannerDraftNewScreenProps) {
  const { dict, m } = useI18n();
  const navigation = useAppNavigation();
  const source = draftSourceOf({ lessonId, studentId });
  // «‹ Черновики ДЗ» from the list, also after a student has been chosen; «‹ Назад» from the student's card and the lesson board.
  const backTitle = useBackTitle();
  const [seed] = useState(peekDraftSeed);
  useEffect(() => {
    takeDraftSeed();
  }, []);

  if (!source) {
    return (
      <TargetChooser
        header={<DetailAppBar title={dict.planner.homeworkPlans.new.title} backTitle={backTitle} testID="draft-new-app-bar" />}
        // No caption over the list: the field says whom the choice is for.
        searchPlaceholder={m.planner.draftNew.forStudent}
        searchLabel={dict.planner.homeworkPlans.new.forStudent}
        screenTestID="planner-draft-new-screen"
        testID="draft-targets"
        onPick={(target) => navigation.setParams({ studentId: target.studentId })}
      />
    );
  }
  // A different source is a different form: its fields must not survive the change.
  return <DraftNew key={draftSourceKey(source)} source={source} seed={seed} backTitle={backTitle} />;
}

function DraftNew({ source, seed, backTitle }: { source: DraftSource; seed: HomeworkDraftSeed | null; backTitle: string }) {
  const theme = useTheme();
  const api = useApi();
  const navigation = useAppNavigation();
  const { dict, m } = useI18n();
  const t = dict.planner.homeworkPlans.new;
  const fromLesson = 'lessonId' in source;

  const form = useQuery({
    queryKey: qk('planner', 'getHomeworkPlanNewForm', source),
    queryFn: () => api.planner.getHomeworkPlanNewForm(source),
    // The members, their marks and the AI switch must be current when a draft is created.
    refetchOnMount: 'always',
  });
  const data = form.data;
  const loadFailed = form.isError || isWaitingForNetwork(form);

  const header = (
    <DetailAppBar
      title={t.title}
      // Only «По итогам занятия «…»»: the student stands in the field (98 §3.7). The line is kept while it is on its way, or
      // the header would grow by it when the form arrives.
      subtitle={data ? (data.kicker ?? undefined) : fromLesson && !loadFailed ? '\u00a0' : undefined}
      backTitle={backTitle}
      testID="draft-new-app-bar"
    />
  );

  // On a tablet the form takes the whole width: the header stands there from the first frame.
  const column = theme.tablet ? 'full' : undefined;

  if (!data) {
    // `404 lessonNotFound` / `studentNotFound`: the source is gone.
    if (form.isError && isNotFoundError(form.error)) return <NotFoundScreen description={errorText(form.error, dict.shells.notFoundDescription)} />;
    return (
      <Screen testID="planner-draft-new-screen" header={header} maxWidth={column}>
        {loadFailed ? (
          <LoadFailure query={form} testID="draft-new-error-state" />
        ) : (
          <LoadingState variant="cards" count={2} accessibilityLabel={m.common.a11y.loading} testID="draft-new-loading" />
        )}
      </Screen>
    );
  }

  if (data.members.length === 0) {
    // A lesson without students: nobody to assign to, so no form.
    return (
      <Screen testID="planner-draft-new-screen" header={header} maxWidth={column}>
        <EmptyState title={t.nobody} testID="draft-new-nobody" />
      </Screen>
    );
  }

  const stale = refreshFailureOf(form);
  const top =
    stale || !data.aiAvailable ? (
      <>
        {stale ? <Notice tone="error" text={errorText(stale.error, m.common.errors.generic)} testID="draft-new-refresh-error" /> : null}
        {!data.aiAvailable ? <Notice tone="warning" text={t.aiUnavailable} testID="draft-new-ai-unavailable" /> : null}
      </>
    ) : undefined;

  return (
    <DraftForm
      form={data}
      start={draftFormStart(seed, data)}
      header={header}
      top={top}
      onChangeStudent={fromLesson ? undefined : () => navigation.setParams({ studentId: undefined })}
    />
  );
}

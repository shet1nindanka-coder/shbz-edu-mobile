import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';

import { errorText, isNotFoundError, qk, useApi } from '@/api';
import { LoadFailure, isWaitingForNetwork, refreshFailureOf } from '@/components/load-failure';
import { keepTogether } from '@/domain/keep-together';
import { format, plural, useI18n } from '@/i18n';
import { useAppNavigation, type ScreenParams } from '@/navigation';
import { DetailAppBar, NotFoundScreen, useBackTitle } from '@/screens/shell';
import { peekDraftSeed, takeDraftSeed, type HomeworkDraftSeed } from '@/services/homework-memory';
import { writeKeptForm } from '@/services/kept-forms';
import { useTheme } from '@/theme';
import { EmptyState, LoadingState, Notice, Screen } from '@/ui';

import { DraftForm } from './drafts/draft-form';
import { draftFormStart, draftSourceKey, draftSourceOf, type DraftSource } from './drafts/drafts-logic';
import { TargetChooser } from './lessons/target-chooser';
import { BegunCard, useBegunForm } from './shared/begun-card';
import { hasPassed, isBegunHomework, isHomeworkDraft, type HomeworkDraft } from './shared/begun-forms';
import { useWallClockText } from './shared/use-wall-clock-text';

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
  /** The students this page has begun with the seed: what is typed into their form afterwards is not taken away by it once more. */
  const [seeded, setSeeded] = useState<readonly string[]>([]);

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
        // «Такое же ещё ученику» chooses for whom: another homework that was begun is not in question there.
        begun={seed === null ? <BegunHomework onContinue={(begunId) => navigation.setParams({ studentId: begunId })} /> : undefined}
      />
    );
  }
  // A different source is a different form: its fields must not survive the change.
  const sourceKey = draftSourceKey(source);
  return (
    <DraftNew
      key={sourceKey}
      source={source}
      sourceKey={sourceKey}
      seed={seed}
      startsAnew={seedIsFor(seed, source) && !seeded.includes(sourceKey)}
      onStarted={() => setSeeded((current) => [...current, sourceKey])}
      backTitle={backTitle}
    />
  );
}

/** A seed is about the student it names, or about anybody (`draftFormStart`). */
function seedIsFor(seed: HomeworkDraftSeed | null, source: DraftSource): boolean {
  return seed !== null && (seed.studentId === undefined || seed.studentId === source.studentId);
}

const BEGUN = 'student-';
const isBegun = (id: string, value: unknown): value is HomeworkDraft => id.startsWith(BEGUN) && isHomeworkDraft(value) && isBegunHomework(value);

/** The homework that was begun last and not made; one from the results of a lesson waits behind the button of that lesson. */
function BegunHomework({ onContinue }: { onContinue: (studentId: string) => void }) {
  const { dict, m, locale } = useI18n();
  const begun = useBegunForm('homework', isBegun);
  const whenOf = useWallClockText();
  if (!begun) return null;
  const { studentName, deadlineAt, numberIds, teacherNote } = begun.value;
  const deadline = hasPassed(deadlineAt, new Date()) ? null : whenOf(deadlineAt);
  const facts = [
    deadline ? keepTogether(format(dict.students.review.deadlineUntil, { date: deadline })) : null,
    numberIds.length > 0 ? plural(locale, numberIds.length, dict.planner.homeworkPlans.list.numberForms) : teacherNote.trim(),
  ];
  return (
    <BegunCard
      studentName={studentName}
      facts={facts.flatMap((fact) => (fact ? [fact] : []))}
      onContinue={() => onContinue(begun.id.slice(BEGUN.length))}
      onDiscard={begun.discard}
      discardLabel={m.planner.draftNew.discard}
      testID="draft-new-begun"
    />
  );
}

type DraftNewProps = {
  source: DraftSource;
  sourceKey: string;
  seed: HomeworkDraftSeed | null;
  /** Another screen has said how this form begins: what was begun here before gives way to it. */
  startsAnew: boolean;
  onStarted: () => void;
  backTitle: string;
};

function DraftNew({ source, sourceKey, seed, startsAnew, onStarted, backTitle }: DraftNewProps) {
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
  const queryClient = useQueryClient();
  const started = useRef(onStarted);
  useEffect(() => {
    if (!startsAnew) return;
    writeKeptForm(queryClient, { member: 'planner', name: 'homework', id: sourceKey }, null);
    started.current();
  }, [startsAnew, sourceKey, queryClient]);
  // Not a frame of the old form under the new beginning.
  const data = startsAnew ? undefined : form.data;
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
      sourceKey={sourceKey}
      start={draftFormStart(seed, data)}
      header={header}
      top={top}
      onChangeStudent={fromLesson ? undefined : () => navigation.setParams({ studentId: undefined })}
    />
  );
}

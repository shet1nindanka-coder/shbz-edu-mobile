import { useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';

import { errorText, isNotFoundError, qk, useApi } from '@/api';
import { LoadFailure, isWaitingForNetwork, refreshFailureOf } from '@/components/load-failure';
import { useI18n } from '@/i18n';
import { useAppNavigation, type ScreenParams } from '@/navigation';
import { DetailAppBar, NotFoundScreen } from '@/screens/shell';
import { useTheme } from '@/theme';
import { LoadingState, Notice, Screen } from '@/ui';

import { LessonKindSwitch } from './lessons/lesson-kind-switch';
import { lessonKindOf, type LessonKind } from './lessons/new-lesson-logic';
import { OpenLessonForm } from './lessons/open-lesson-form';
import { SoloLessonForm } from './lessons/solo-lesson-form';
import { TargetChooser } from './lessons/target-chooser';

/** Route params of `planner.lessonNew` (`ScreenParams` in src/navigation/routes.ts; 93-sync-lessons §2.5.1). */
// There is no inner step: picking a student and «Сменить» replace the route itself (93-sync-lessons §2.5.2),
// so the iOS back gesture always leaves the screen.
export type PlannerLessonNewScreenProps = ScreenParams['planner.lessonNew'];

/**
 * «Новое занятие» (`planner.lessonNew`, 93-sync-lessons §2.5) — one screen, two kinds, switched in the header:
 * «Одному ученику» — choose the student (`?studentId` absent), then one form for the AI pick and the manual
 * choice; «Открытое, с записью» (`?kind=open`) — the open lesson of the schedule. Every switch replaces the
 * route, so "back" leaves the screen. There are no groups: several students meet at an open lesson.
 */
export function PlannerLessonNewScreen({ studentId, kind: kindParam }: PlannerLessonNewScreenProps) {
  const navigation = useAppNavigation();
  const { dict } = useI18n();
  const kind = lessonKindOf(kindParam);

  const switchKind = (next: LessonKind) =>
    navigation.replace(
      next === 'open' ? { screen: 'planner.lessonNew', kind: 'open' } : studentId ? { screen: 'planner.lessonNew', studentId } : { screen: 'planner.lessonNew' },
    );

  // The back link names no section: «Новое занятие» is opened from «Занятия», «Расписание», «Обзор» and the
  // student's card, and back returns to whichever it was (93-sync-lessons §3.7: the opening section). A fixed
  // «Занятия» would name the wrong one; the generic «Назад» is right from every opener.
  const header = (
    <DetailAppBar
      title={dict.planner.lessonNew.title}
      aside={<LessonKindSwitch kind={kind} onChange={switchKind} />}
      testID="lesson-new-app-bar"
    />
  );

  if (kind === 'open') return <OpenLessonForm header={header} />;
  if (!studentId) {
    return (
      <TargetChooser
        header={header}
        searchPlaceholder={dict.planner.lessonNew.forStudent}
        screenTestID="planner-lesson-new-screen"
        testID="lesson-targets"
        onPick={(target) => navigation.replace({ screen: 'planner.lessonNew', studentId: target.studentId })}
      />
    );
  }
  // A different student is a different form: its fields must not survive the change.
  return <SoloLesson key={studentId} studentId={studentId} header={header} />;
}

function SoloLesson({ studentId, header }: { studentId: string; header: ReactNode }) {
  const theme = useTheme();
  const api = useApi();
  const { dict, m } = useI18n();
  const target = { studentId };
  const form = useQuery({
    queryKey: qk('planner', 'getLessonNewForm', target),
    queryFn: () => api.planner.getLessonNewForm(target),
    // Speeds, the «уже был на занятии» marks and the AI switch must be current when a lesson is composed.
    refetchOnMount: 'always',
  });
  const data = form.data;

  if (!data) {
    // `404 studentNotFound`: the student is gone (a deep link, a deleted account).
    if (form.isError && isNotFoundError(form.error)) {
      return <NotFoundScreen description={errorText(form.error, dict.shells.notFoundDescription)} />;
    }
    return (
      // On a tablet the form takes the whole width: the header stands there from the first frame.
      <Screen testID="planner-lesson-new-screen" header={header} maxWidth={theme.tablet ? 'full' : undefined}>
        {form.isError || isWaitingForNetwork(form) ? (
          <LoadFailure query={form} testID="lesson-new-error-state" />
        ) : (
          <LoadingState variant="cards" count={2} accessibilityLabel={m.common.a11y.loading} testID="lesson-new-loading" />
        )}
      </Screen>
    );
  }

  const stale = refreshFailureOf(form);
  const top =
    stale || !data.aiAvailable ? (
      <>
        {stale ? <Notice tone="error" text={errorText(stale.error, m.common.errors.generic)} testID="lesson-new-refresh-error" /> : null}
        {!data.aiAvailable ? <Notice tone="warning" text={dict.planner.lessonNew.aiUnavailable} testID="lesson-new-ai-unavailable" /> : null}
      </>
    ) : null;

  return <SoloLessonForm form={data} header={header} top={top} />;
}

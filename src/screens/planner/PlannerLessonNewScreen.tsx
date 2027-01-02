import { useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';

import { errorText, isNotFoundError, qk, useApi } from '@/api';
import { LoadFailure, isWaitingForNetwork, refreshFailureOf } from '@/components/load-failure';
import { useI18n } from '@/i18n';
import { useAppNavigation, type ScreenParams } from '@/navigation';
import { DetailAppBar, NotFoundScreen, useBackTitle } from '@/screens/shell';
import { useTheme } from '@/theme';
import { LoadingState, Notice, Screen } from '@/ui';

import { LessonKindSwitch } from './lessons/lesson-kind-switch';
import type { LessonDayProps } from './lessons/lesson-when-fields';
import { lessonKindOf, type LessonKind } from './lessons/new-lesson-logic';
import { OpenLessonForm } from './lessons/open-lesson-form';
import { SoloLessonForm } from './lessons/solo-lesson-form';
import { TargetChooser } from './lessons/target-chooser';
import { BegunCard, useBegunForm } from './shared/begun-card';
import { hasPassed, isBegunLesson, isBegunOpenLesson, isOpenDraft, isSoloDraft, type OpenLessonDraft, type SoloLessonDraft } from './shared/begun-forms';
import { useWallClockText } from './shared/use-wall-clock-text';

/** Route params of `planner.lessonNew` (`ScreenParams` in src/navigation/routes.ts; 93-sync-lessons §2.5.1). */
// There is no inner step: picking a student and «Сменить» replace the route itself (93-sync-lessons §2.5.2),
// so the iOS back gesture always leaves the screen.
export type PlannerLessonNewScreenProps = ScreenParams['planner.lessonNew'];

/**
 * «Новое занятие» (`planner.lessonNew`, 93-sync-lessons §2.5) — one screen, two kinds, switched in the header:
 * «Одному ученику» — choose the student (`?studentId` absent), then one form for the AI pick and the manual
 * choice; «Открытое, с записью» (`?kind=open`) — the open lesson of the schedule. Every switch replaces the
 * route, so "back" leaves the screen. There are no groups: several students meet at an open lesson.
 *
 * `?day=` is the day of the schedule under which «Составить» was pressed (102 · 4.3): every one of those steps takes it along, but «Продолжить: …», which
 * opens the begun form with its own time. Once another day is picked in a form, that is the day of the page: a look at the other kind and back would else
 * bring the first one again.
 */
export function PlannerLessonNewScreen({ studentId, kind: kindParam, day }: PlannerLessonNewScreenProps) {
  const navigation = useAppNavigation();
  const { dict } = useI18n();
  const kind = lessonKindOf(kindParam);
  const backTitle = useBackTitle();

  // The chosen student goes along: the open form does not ask for him, and back at «Одному ученику» he is still chosen.
  const switchKind = (next: LessonKind) =>
    navigation.replace({ screen: 'planner.lessonNew', ...(next === 'open' ? { kind: 'open' as const } : {}), ...(studentId ? { studentId } : {}), day });
  const followStart = (startsAt: string) => {
    const picked = startsAt.slice(0, 10) || undefined;
    if (day !== undefined && picked !== day) navigation.setParams({ day: picked });
  };

  // «Новое занятие» is opened from «Занятия», «Обзор», the student's card and an empty day of «Расписание», and back returns to whichever it was
  // (93-sync-lessons §3.7: the opening section): the link names it.
  const header = (
    <DetailAppBar
      title={dict.planner.lessonNew.title}
      backTitle={backTitle}
      aside={<LessonKindSwitch kind={kind} onChange={switchKind} />}
      testID="lesson-new-app-bar"
    />
  );

  if (kind === 'open') return <OpenLessonForm header={header} day={day} onPickStart={followStart} />;
  if (!studentId) {
    return (
      <TargetChooser
        header={header}
        begun={
          <>
            <BegunLesson onContinue={(begunId) => navigation.replace({ screen: 'planner.lessonNew', studentId: begunId })} />
            <BegunOpenLesson onContinue={() => navigation.replace({ screen: 'planner.lessonNew', kind: 'open' })} />
          </>
        }
        searchPlaceholder={dict.planner.lessonNew.forStudent}
        screenTestID="planner-lesson-new-screen"
        testID="lesson-targets"
        onPick={(target) => navigation.replace({ screen: 'planner.lessonNew', studentId: target.studentId, day })}
      />
    );
  }
  // A different student is a different form: its fields must not survive the change.
  return <SoloLesson key={studentId} studentId={studentId} header={header} day={day} onPickStart={followStart} />;
}

const isBegun = (_id: string, value: unknown): value is SoloLessonDraft => isSoloDraft(value) && isBegunLesson(value);

/** The lesson that was begun last and not made: when it is, and how it is called. */
function BegunLesson({ onContinue }: { onContinue: (studentId: string) => void }) {
  const { dict, m } = useI18n();
  const begun = useBegunForm('lesson', isBegun);
  const whenOf = useWallClockText();
  if (!begun) return null;
  const { studentName, when } = begun.value;
  const time = hasPassed(when.startsAt, new Date()) ? null : whenOf(when.startsAt);
  return (
    <BegunCard
      studentName={studentName}
      facts={[time ?? dict.planner.common.noTimeShort, when.title.trim()].filter(Boolean)}
      onContinue={() => onContinue(begun.id)}
      onDiscard={begun.discard}
      discardLabel={m.planner.lessonNew.discard}
      testID="lesson-new-begun"
    />
  );
}

const isBegunOpen = (_id: string, value: unknown): value is OpenLessonDraft => isOpenDraft(value) && isBegunOpenLesson(value);

/** The open lesson that was begun and not made: its form is behind the other tab, and after a restart nothing said that it was there (Игорь). */
function BegunOpenLesson({ onContinue }: { onContinue: () => void }) {
  const { dict, m } = useI18n();
  const begun = useBegunForm('openLesson', isBegunOpen);
  const whenOf = useWallClockText();
  if (!begun) return null;
  const { when } = begun.value;
  const time = hasPassed(when.startsAt, new Date()) ? null : whenOf(when.startsAt);
  return (
    <BegunCard
      studentName={null}
      facts={[time ?? dict.planner.common.noTimeShort, when.title.trim()].filter(Boolean)}
      onContinue={onContinue}
      onDiscard={begun.discard}
      discardLabel={m.planner.lessonNew.discardOpen}
      testID="lesson-new-begun-open"
    />
  );
}

function SoloLesson({ studentId, header, ...asked }: { studentId: string; header: ReactNode } & LessonDayProps) {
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

  return <SoloLessonForm form={data} header={header} top={top} {...asked} />;
}

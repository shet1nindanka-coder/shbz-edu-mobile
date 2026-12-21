// `planner.lessonNew` — thin route: reads the params and renders the screen. `?kind=open` = an open lesson
// with sign-up, anything else = the individual lesson (93-sync-lessons §2.5.1).
import { Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { lessonKindParam, stringParam } from '@/navigation/routes';
import { PlannerLessonNewScreen } from '@/screens/planner/PlannerLessonNewScreen';

export { RouteErrorBoundary as ErrorBoundary } from '@/screens/shell';

export default function PlannerLessonNewRoute() {
  const { studentId, kind } = useLocalSearchParams<{ studentId?: string; kind?: string }>();
  // While a target picked on the chooser is open, "back" (the app bar arrow, Android's back) returns to
  // the chooser inside this route. The iOS edge swipe would pop the whole route instead, so it is off
  // for that step: no back gesture may leave the screen while the visible back goes to the chooser.
  const [innerStep, setInnerStep] = useState(false);
  return (
    <>
      <Stack.Screen options={{ gestureEnabled: !innerStep }} />
      <PlannerLessonNewScreen studentId={stringParam(studentId)} kind={lessonKindParam(kind)} onInnerStepChange={setInnerStep} />
    </>
  );
}

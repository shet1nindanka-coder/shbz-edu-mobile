// `planner.lessonNew` — thin route: reads the params and renders the screen. `?kind=open` = an open lesson
// with sign-up, anything else = the individual lesson (93-sync-lessons §2.5.1). `?day=` — the day of the schedule it is composed for (102 · 4.3).
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { zonedDayKey } from '@/domain/time-zone';
import { composeDayParam, lessonKindParam, stringParam } from '@/navigation/routes';
import { PlannerLessonNewScreen } from '@/screens/planner/PlannerLessonNewScreen';

export { RouteErrorBoundary as ErrorBoundary } from '@/screens/shell';

export default function PlannerLessonNewRoute() {
  const { studentId, kind, day } = useLocalSearchParams<{ studentId?: string; kind?: string; day?: string }>();
  // As the page was opened: a form that is being filled in does not lose its day at midnight — its field says that the time has passed.
  const [today] = useState(() => zonedDayKey(Date.now()));
  return <PlannerLessonNewScreen studentId={stringParam(studentId)} kind={lessonKindParam(kind)} day={composeDayParam(day, today)} />;
}

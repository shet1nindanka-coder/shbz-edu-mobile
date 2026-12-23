// `lessonCall.main` — the page of a lesson's video call (docs/spec/95-sync-lesson-call.md §3.8): a root-stack route
// above the role tree, full screen, no dock, no iOS edge swipe. The picture itself is drawn by `CallHost` in the root
// layout. The `lessonId` param is untrusted (the address is shared as a link): any non-empty id goes to the API, which
// answers 404 for the rest.
import { useLocalSearchParams } from 'expo-router';
import { useCallback } from 'react';

import { useAppNavigation } from '@/navigation';
import { lessonParentLink, requiredParam } from '@/navigation/routes';
import { useCurrentUser } from '@/providers';
import { LessonCallScreen } from '@/screens/lesson-call';

export { RouteErrorBoundary as ErrorBoundary } from '@/screens/shell';

export default function LessonCallRoute() {
  const { lessonId: raw } = useLocalSearchParams<{ lessonId?: string }>();
  const lessonId = requiredParam(raw);
  const nav = useAppNavigation();
  const { role } = useCurrentUser();
  const onBack = useCallback(() => nav.backTo(lessonParentLink('lessonCall.main', role, lessonId)), [lessonId, nav, role]);
  return <LessonCallScreen lessonId={lessonId} onBack={onBack} />;
}

// `board.main` — the lesson whiteboard (docs/spec/93-sync-whiteboard.md §3.8.1): a root-stack route above the
// role tree, full screen, no dock, no iOS edge swipe (the root layout's options). The `lessonId` param is
// untrusted (every route is a deep link): any non-empty id goes to the API, which answers 404 for the rest.
// «К занятию»: back through the history when there is one, else to the lesson's screen of the role (the site's
// `backHref`: the student's lesson tab, the staff's lesson card).
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback } from 'react';

import { useAppNavigation } from '@/navigation';
import { requiredParam } from '@/navigation/routes';
import { useCurrentUser } from '@/providers';
import { BoardScreen, boardBackLink } from '@/screens/board';
import { ModalRouteFrame } from '@/screens/shell';

export { RouteErrorBoundary as ErrorBoundary } from '@/screens/shell';

export default function BoardRoute() {
  const { lessonId: raw } = useLocalSearchParams<{ lessonId?: string }>();
  const lessonId = requiredParam(raw);
  const nav = useAppNavigation();
  const { role } = useCurrentUser();
  const onBack = useCallback(() => {
    if (router.canGoBack()) router.back();
    else nav.open(boardBackLink(role, lessonId));
  }, [lessonId, nav, role]);
  return (
    <ModalRouteFrame presentation="fullScreen">
      <BoardScreen lessonId={lessonId} onBack={onBack} />
    </ModalRouteFrame>
  );
}

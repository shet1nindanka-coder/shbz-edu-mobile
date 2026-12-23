// `board.pdf` — the PDF of a closed lesson board (docs/spec/95-sync-whiteboard.md §3.8): a root-stack route above the
// role tree, full screen, no dock, the edge swipe works. The `lessonId` param is untrusted: any non-empty id goes to
// the API, which answers 404 for the rest.
import { useLocalSearchParams } from 'expo-router';
import { useCallback } from 'react';

import { useAppNavigation } from '@/navigation';
import { lessonParentLink, requiredParam } from '@/navigation/routes';
import { useCurrentUser } from '@/providers';
import { BoardPdfScreen } from '@/screens/board/BoardPdfScreen';

export { RouteErrorBoundary as ErrorBoundary } from '@/screens/shell';

export default function BoardPdfRoute() {
  const { lessonId: raw } = useLocalSearchParams<{ lessonId?: string }>();
  const lessonId = requiredParam(raw);
  const nav = useAppNavigation();
  const { role } = useCurrentUser();
  const onBack = useCallback(() => nav.backTo(lessonParentLink('board.pdf', role, lessonId)), [lessonId, nav, role]);
  return <BoardPdfScreen lessonId={lessonId} onBack={onBack} />;
}

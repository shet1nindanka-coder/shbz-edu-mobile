// `board.main` — the lesson whiteboard (docs/spec/93-sync-whiteboard.md §3.8.1): a root-stack route above the
// role tree, full screen, no dock, no iOS edge swipe (the root layout's options). The `lessonId` param is
// untrusted (every route is a deep link): any non-empty id goes to the API, which answers 404 for the rest.
import { ModalRouteFrame, SyncPlaceholderScreen } from '@/screens/shell';

export { RouteErrorBoundary as ErrorBoundary } from '@/screens/shell';

export default function BoardRoute() {
  // SYNC-TODO(board): read `lessonId` (`requiredParam(useLocalSearchParams().lessonId)`) and render
  // `<BoardScreen lessonId={…} />` from `src/screens/board` once the board area ships it.
  return (
    <ModalRouteFrame presentation="fullScreen">
      <SyncPlaceholderScreen screen="board.main" detail />
    </ModalRouteFrame>
  );
}

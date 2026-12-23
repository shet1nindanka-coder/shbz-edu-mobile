import type { ScreenParams } from '@/navigation';
import { SyncPlaceholderScreen } from '@/screens/shell';

export type BoardPdfScreenProps = ScreenParams['board.pdf'] & {
  /** The way the user came, or the lesson when a link opened this screen (the route decides). */
  onBack: () => void;
};

// SYNC-TODO(board): the PDF of a closed board — `board.downloadPdf` in the shared `FileViewer`, its loading, 404 and
// failure states, `onBack` in the header (docs/spec/95-sync-whiteboard.md §3.8).
export function BoardPdfScreen(_props: BoardPdfScreenProps) {
  return <SyncPlaceholderScreen screen="board.pdf" detail />;
}

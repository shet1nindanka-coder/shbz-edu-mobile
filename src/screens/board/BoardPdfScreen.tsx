// `board.pdf` — the PDF of a closed lesson board (docs/spec/95-sync-whiteboard.md A2, §3.8; 96 R27): kept seven days after the
// closing. A screen of its own, not `openFiles` from three places: the notification is a link, and the local address of a
// document never travels in a URL. The schedules, the lesson page and the notification all open it. Loading → the header with
// a sheet-shaped skeleton; no such lesson, no access, expired → 404; the file → the shared viewer.
import { useQuery } from '@tanstack/react-query';

import { isApiError, useApi } from '@/api';
import { FileViewer } from '@/components/files';
import { LoadFailure, isLoadFailed } from '@/components/load-failure';
import { useI18n } from '@/i18n';
import type { ScreenParams } from '@/navigation';
import { DetailAppBar } from '@/screens/shell';
import { Screen, Skeleton } from '@/ui';

import { BoardNotFound } from './board-not-found';

export type BoardPdfScreenProps = ScreenParams['board.pdf'] & {
  /** The way the user came, or the lesson when a link opened this screen (the route decides). */
  onBack: () => void;
};

/** Height of the placeholder of a sheet. */
const SKELETON_HEIGHT = 240;

export function BoardPdfScreen({ lessonId, onBack }: BoardPdfScreenProps) {
  const api = useApi();
  const { dict, m } = useI18n();
  const title = dict.whiteboard.pdf;
  // The file is asked for each time the screen opens: a kept address could outlive the PDF.
  const query = useQuery({
    queryKey: ['board', 'downloadPdf', lessonId],
    queryFn: () => api.board.downloadPdf(lessonId),
    staleTime: Infinity,
    gcTime: 0,
  });

  if (query.data) {
    const { uri, fileName } = query.data;
    return (
      <FileViewer
        files={[{ id: `board-pdf-${lessonId}`, originalName: fileName, mimeType: 'application/pdf', localUri: uri }]}
        title={title}
        onClose={onBack}
        testID="board-pdf"
      />
    );
  }
  if (isApiError(query.error) && query.error.status === 404) {
    return <BoardNotFound error={query.error} backLabel={m.common.back} onBack={onBack} testID="board-pdf-not-found" />;
  }
  return (
    <Screen header={<DetailAppBar title={title} onBack={onBack} />} testID={isLoadFailed(query) ? 'board-pdf-error' : 'board-pdf-loading'}>
      {isLoadFailed(query) ? <LoadFailure query={query} /> : <Skeleton width="100%" height={SKELETON_HEIGHT} radius="lg" />}
    </Screen>
  );
}

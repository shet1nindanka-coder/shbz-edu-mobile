// `board.pdf` — the PDF of a closed lesson board (docs/spec/95-sync-whiteboard.md A2, §3.8; 96 R27): kept seven days after the
// closing. A screen of its own, not `openFiles` from three places: the notification is a link, and the local address of a
// document never travels in a URL. The schedules, the lesson page and the notification all open it. Loading → the header with
// a sheet-shaped skeleton; no such lesson, no access, expired → 404; the file → the shared viewer.
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { isApiError, useApi } from '@/api';
import { FileViewer } from '@/components/files';
import { LoadFailure, isLoadFailed } from '@/components/load-failure';
import { SHEET } from '@/domain/whiteboard-sheet';
import { useI18n } from '@/i18n';
import type { ScreenParams } from '@/navigation';
import { DetailAppBar } from '@/screens/shell';
import { makeStyles } from '@/theme';
import { Screen, Skeleton, Text } from '@/ui';

import { BoardNotFound } from './board-not-found';
import { boardPdfTitle, knownBoardLesson } from './board-pdf-title';

export type BoardPdfScreenProps = ScreenParams['board.pdf'] & {
  /** The way the user came, or the lesson when a link opened this screen (the route decides). */
  onBack: () => void;
};

/** The placeholder is a sheet as well: portrait A4, as wide as the page of a phone, and of a tablet no wider than it is read at. */
const SHEET_WIDTH = 560;
const useStyles = makeStyles(() => ({ sheet: { width: '100%', maxWidth: SHEET_WIDTH, height: 'auto', alignSelf: 'center', aspectRatio: SHEET.width / SHEET.height } }));

export function BoardPdfScreen({ lessonId, onBack }: BoardPdfScreenProps) {
  const api = useApi();
  const styles = useStyles();
  const { dict, m, locale, zone } = useI18n();
  const queryClient = useQueryClient();
  // Which board it is: by its lesson, which the app has read before it came here. Looked up once: the title does not change under him.
  const [lesson] = useState(() => knownBoardLesson(queryClient, lessonId));
  const title = lesson ? boardPdfTitle(lesson, dict.planner.lessonBoard.topicMore, locale, zone) : dict.whiteboard.pdf;
  const spoken = lesson ? `${dict.whiteboard.pdf}, ${title}` : title;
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
        spokenTitle={spoken}
        onClose={onBack}
        testID="board-pdf"
      />
    );
  }
  if (isApiError(query.error) && query.error.status === 404) {
    return <BoardNotFound error={query.error} backLabel={m.common.back} onBack={onBack} testID="board-pdf-not-found" />;
  }
  return (
    <Screen
      header={
        <DetailAppBar
          title={title}
          titleNode={
            <Text variant="pageTitleRow" accessibilityRole="header" accessibilityLabel={spoken}>
              {title}
            </Text>
          }
          onBack={onBack}
        />
      }
      testID={isLoadFailed(query) ? 'board-pdf-error' : 'board-pdf-loading'}
    >
      {isLoadFailed(query) ? <LoadFailure query={query} /> : <Skeleton radius="sm" style={styles.sheet} />}
    </Screen>
  );
}

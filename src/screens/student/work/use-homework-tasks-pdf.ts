import { useCallback, useRef, useState } from 'react';

import { failedActionText, hasErrorCode, useApi } from '@/api';
import type { DownloadedFile } from '@/api/types';
import { useI18n } from '@/i18n';
import { useAppNavigation } from '@/navigation';

export type HomeworkTasksPdf = {
  /** Builds the tasks of the homework and opens them in the file viewer. */
  download: () => Promise<void>;
  pending: boolean;
  /** Why the last attempt failed, ready to show; null after a success or a dismissal. */
  error: string | null;
  dismissError: () => void;
};

/**
 * «Скачать задания» of a homework (site `/student/homeworks/{id}/pdf`, decision of 01.12.2026): the tasks
 * only — the answers are never given to the student. When the server cannot print a PDF (`503
 * pdfRendererUnavailable`) the printable HTML of the same document is fetched instead, as the site falls
 * back to it. A server that is only busy (`503 pdfBusy`) is not that case: its text is shown and the student
 * presses again (95-sync-student §2.9). The file opens in the app's viewer, titled with the homework's label.
 */
export function useHomeworkTasksPdf(assignmentId: string, title: string): HomeworkTasksPdf {
  const api = useApi();
  const navigation = useAppNavigation();
  const { m } = useI18n();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const busy = useRef(false);

  const download = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    setError(null);
    try {
      let file: DownloadedFile;
      let mimeType = 'application/pdf';
      try {
        file = await api.studentWork.downloadHomeworkPdf(assignmentId);
      } catch (failure) {
        if (!hasErrorCode(failure, 'pdfRendererUnavailable')) throw failure;
        file = await api.studentWork.downloadHomeworkPdf(assignmentId, { format: 'html' });
        mimeType = 'text/html';
      }
      navigation.openFiles([{ id: `homework-tasks-${assignmentId}`, originalName: file.fileName, mimeType, localUri: file.uri }], { title });
    } catch (failure) {
      setError(failedActionText(failure, m.common.files.downloadFailed));
    } finally {
      busy.current = false;
      setPending(false);
    }
  }, [api, assignmentId, m.common.files.downloadFailed, navigation, title]);

  return { download, pending, error, dismissError: useCallback(() => setError(null), []) };
}

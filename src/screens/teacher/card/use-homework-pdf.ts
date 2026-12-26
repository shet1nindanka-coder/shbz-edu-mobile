import { useCallback, useRef, useState } from 'react';

import { failedActionText, useApi } from '@/api';
import { useRetryWait } from '@/components/retry-wait';
import { useI18n } from '@/i18n';
import { useAppNavigation } from '@/navigation';

import { useOnLeave } from '../students/use-on-leave';

export type HomeworkPdfPart = 'tasks' | 'answers';

export type HomeworkPdf = {
  open: (part: HomeworkPdfPart) => void;
  /** The part being built, or null. */
  pending: HomeworkPdfPart | null;
  /** Why the last one was not built, and which one it was: «Повторить» asks for the same. */
  failure: { part: HomeworkPdfPart; text: string } | null;
  dismissError: () => void;
  /** Seconds until the next PDF may be asked for (`503 pdfBusy`, `429 rateLimited`); 0 = now. */
  waitSeconds: number;
};

/**
 * The two PDFs of a homework card (the site's `/teacher/homeworks/{id}/pdf[?answers=1]`, owner decision
 * 01.12.2026; items of its «⋯» since 22.12.2026): the tasks and the answers as two separate documents in the
 * lesson-handout layout, opened in the app's file viewer (where they can be shared).
 */
export function useHomeworkPdf(assignmentId: string, label: string, onOpenViewer?: () => void): HomeworkPdf {
  const api = useApi();
  const navigation = useAppNavigation();
  const { m } = useI18n();
  const t = m.teacher.review;
  const [pending, setPending] = useState<HomeworkPdfPart | null>(null);
  const [failure, setFailure] = useState<HomeworkPdf['failure']>(null);
  const wait = useRetryWait();
  const noteWait = wait.note;
  const busy = useRef(false);

  // Read or not, it is about a press made before the teacher went elsewhere.
  useOnLeave(() => setFailure(null));

  const open = useCallback(
    (part: HomeworkPdfPart) => {
      if (busy.current) return;
      busy.current = true;
      setPending(part);
      setFailure(null);
      api.teacherStudents
        .downloadHomeworkPdf(assignmentId, part)
        .then(
          (file) => {
            onOpenViewer?.();
            navigation.openFiles([{ id: `homework-${part}-${assignmentId}`, originalName: file.fileName, mimeType: 'application/pdf', localUri: file.uri }], {
              // The menu says «Задания (PDF)»; a document that is open is a PDF anyway.
              title: `${label} · ${part === 'answers' ? t.answers : t.tasks}`,
            });
          },
          (error: unknown) => {
            setFailure({ part, text: failedActionText(error, m.common.files.downloadFailed) });
            noteWait(error);
          },
        )
        .finally(() => {
          busy.current = false;
          setPending(null);
        });
    },
    [api, assignmentId, label, m.common.files.downloadFailed, navigation, noteWait, onOpenViewer, t.answers, t.tasks],
  );

  return { open, pending, failure, dismissError: useCallback(() => setFailure(null), []), waitSeconds: wait.seconds };
}

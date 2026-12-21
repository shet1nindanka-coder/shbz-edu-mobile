import { useCallback, useRef, useState } from 'react';

import { errorText, useApi } from '@/api';
import { useI18n } from '@/i18n';
import { useAppNavigation } from '@/navigation';

export type HomeworkPdfPart = 'tasks' | 'answers';

export type HomeworkPdf = {
  open: (part: HomeworkPdfPart) => void;
  /** The part being built, or null. */
  pending: HomeworkPdfPart | null;
  error: string | null;
  dismissError: () => void;
};

/**
 * «PDF ▾» of a homework card (the site's `/teacher/homeworks/{id}/pdf[?answers=1]`, owner decision
 * 01.12.2026): the tasks and the answers as two separate PDFs in the lesson-handout layout, opened in the
 * app's file viewer (where they can be shared).
 */
export function useHomeworkPdf(assignmentId: string, label: string, onOpenViewer?: () => void): HomeworkPdf {
  const api = useApi();
  const navigation = useAppNavigation();
  const { dict, m } = useI18n();
  const t = dict.students.review;
  const [pending, setPending] = useState<HomeworkPdfPart | null>(null);
  const [error, setError] = useState<string | null>(null);
  const busy = useRef(false);

  const open = useCallback(
    (part: HomeworkPdfPart) => {
      if (busy.current) return;
      busy.current = true;
      setPending(part);
      setError(null);
      api.teacherStudents
        .downloadHomeworkPdf(assignmentId, part)
        .then(
          (file) => {
            onOpenViewer?.();
            navigation.openFiles([{ id: `homework-${part}-${assignmentId}`, originalName: file.fileName, mimeType: 'application/pdf', localUri: file.uri }], {
              title: `${label} · ${part === 'answers' ? t.pdfAnswers : t.pdfTasks}`,
            });
          },
          (failure: unknown) => setError(errorText(failure, m.common.files.downloadFailed)),
        )
        .finally(() => {
          busy.current = false;
          setPending(null);
        });
    },
    [api, assignmentId, label, m.common.files.downloadFailed, navigation, onOpenViewer, t.pdfAnswers, t.pdfTasks],
  );

  return { open, pending, error, dismissError: useCallback(() => setError(null), []) };
}

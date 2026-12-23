import { useCallback, useState } from 'react';

import { errorText, hasErrorCode, useApi } from '@/api';
import { useRetryWait, type RetryWait } from '@/components/retry-wait';
import { useI18n } from '@/i18n';
import { useAppNavigation } from '@/navigation';
import { isOnline } from '@/services/network';

import { handoutFileId, handoutFileName, handoutMimeType, type HandoutFileInfo, type HandoutVariant } from './handout-file';

export type HandoutRequest = HandoutVariant &
  HandoutFileInfo & {
    /** Lesson id, or a homework-draft id together with `answers: true` (a draft has only the answer sheet). */
    lessonId: string;
  };

export type HandoutFailure = {
  text: string;
  /**
   * `503 pdfRendererUnavailable`: the PDF cannot be built — offer the HTML print version instead.
   */
  canOpenPrintVersion: boolean;
  /**
   * `503 pdfBusy`: the server builds too many PDFs now, this one will come in a minute — offer «Повторить»
   * once the wait is over, and not the print version (95-sync-shell §3.3).
   */
  canRetry: boolean;
  request: HandoutRequest;
};

export type Handout = {
  /** Opens the handout in the file viewer; a refusal lands in `failure`. */
  open: (request: HandoutRequest) => void;
  failure: HandoutFailure | null;
  dismiss: () => void;
  /** Cooling down after `429 rateLimited` (30 handouts / 60 s) and `503 pdfBusy` (the server's 60 s). */
  wait: RetryWait;
};

/**
 * The printable handout / answer sheet of a lesson (05 §1.4, 90-addendum-2 A.2.6). `getHandoutUrl` is the
 * one synchronous method of the contract: it only builds an address, the file viewer downloads it. The
 * mock runs the request's checks inside the builder, so a refusal is thrown right here.
 *
 * `onOpenViewer` is called right before the file viewer opens, and only then: a refused handout opens nothing.
 */
export function useHandout(onOpenViewer?: () => void): Handout {
  const api = useApi();
  const navigation = useAppNavigation();
  const { dict, m } = useI18n();
  const wait = useRetryWait();
  const [failure, setFailure] = useState<HandoutFailure | null>(null);
  const note = wait.note;

  const open = useCallback(
    (request: HandoutRequest) => {
      setFailure(null);
      const format = request.format ?? 'pdf';
      // The builder makes no request, so it cannot notice a missing connection; the viewer would only
      // fail later, on the download. Say it here, where the teacher pressed the button.
      if (!isOnline()) {
        setFailure({ text: dict.connection.offlineAny, canOpenPrintVersion: false, canRetry: false, request });
        return;
      }
      try {
        const url = api.planner.getHandoutUrl(request.lessonId, {
          format,
          ...(request.studentId ? { studentId: request.studentId } : {}),
          ...(request.answers ? { answers: true } : {}),
        });
        onOpenViewer?.();
        navigation.openFiles(
          [
            {
              id: handoutFileId(request.lessonId, { ...request, format }),
              originalName: handoutFileName(request, { answers: request.answers, format }),
              mimeType: handoutMimeType(format),
              localUri: url,
            },
          ],
          { title: request.answers ? m.planner.handout.answersTitle : m.planner.handout.title },
        );
      } catch (error) {
        note(error);
        const rendererDown = hasErrorCode(error, 'pdfRendererUnavailable');
        setFailure({
          // The server's text for this code tells a browser user to press Ctrl+P; the app has its own wording.
          text: rendererDown ? m.planner.handout.rendererUnavailable : errorText(error, m.planner.handout.failed),
          canOpenPrintVersion: rendererDown && format === 'pdf',
          canRetry: hasErrorCode(error, 'pdfBusy'),
          request,
        });
      }
    },
    [api, navigation, dict, m, note, onOpenViewer],
  );

  const dismiss = useCallback(() => setFailure(null), []);
  return { open, failure, dismiss, wait };
}

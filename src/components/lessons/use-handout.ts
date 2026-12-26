import { useCallback, useRef, useState } from 'react';

import { failedActionText, hasErrorCode, isNetworkError, useApi } from '@/api';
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
  /** Another press, another failure: a floating card comes in anew (`HandoutToast`). */
  n: number;
  text: string;
  /**
   * `503 pdfRendererUnavailable`: the PDF cannot be built — offer the HTML print version instead.
   */
  canOpenPrintVersion: boolean;
  /**
   * `503 pdfBusy`: the server builds too many PDFs now, this one will come in a minute — offer «Повторить»
   * once the wait is over, and not the print version (95-sync-shell §3.3). No connection as well: the text says what was not done
   * and stays true when it is back, the strip on top says that there is none.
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
  const { m } = useI18n();
  const wait = useRetryWait();
  const [failure, setFailure] = useState<HandoutFailure | null>(null);
  const note = wait.note;
  const failures = useRef(0);
  const fail = useCallback((what: Omit<HandoutFailure, 'n'>) => setFailure({ ...what, n: (failures.current += 1) }), []);

  const open = useCallback(
    (request: HandoutRequest) => {
      setFailure(null);
      const format = request.format ?? 'pdf';
      // The builder makes no request, so it cannot notice a missing connection; the viewer would only
      // fail later, on the download. Say it here, where the teacher pressed the button.
      if (!isOnline()) {
        fail({ text: m.planner.handout.failed, canOpenPrintVersion: false, canRetry: true, request });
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
        fail({
          // The server's text for this code tells a browser user to press Ctrl+P; the app has its own wording.
          text: rendererDown ? m.planner.handout.rendererUnavailable : failedActionText(error, m.planner.handout.failed),
          canOpenPrintVersion: rendererDown && format === 'pdf',
          canRetry: hasErrorCode(error, 'pdfBusy') || isNetworkError(error),
          request,
        });
      }
    },
    [api, fail, navigation, m, note, onOpenViewer],
  );

  const dismiss = useCallback(() => setFailure(null), []);
  return { open, failure, dismiss, wait };
}

import { UndoToast } from '@/components/undo-toast';
import { useWaitText } from '@/components/retry-wait';
import { useI18n } from '@/i18n';
import { useForegroundTimeout } from '@/services/clock';

import type { Handout, HandoutFailure } from './use-handout';

/** Long enough to read the sentence and to press the button beside it. */
export const HANDOUT_TOAST_MS = 8000;

export type HandoutToastProps = {
  handout: Handout;
  testID?: string;
};

/**
 * Why a handout did not open, where the person looks after the press: a floating card at the foot of the page, over the dock — a
 * sibling of the `Screen`. The notice in the flow stood at the top of a board that had been scrolled to its last student, and the press
 * on «Задания (PDF)» seemed to have done nothing. «Повторить», or «Версия для печати» when the PDF cannot be built at all. It leaves
 * after 8 seconds or by ✕; while the server has named a wait it stays and counts it down instead of the button.
 */
export function HandoutToast({ handout, testID = 'handout-toast' }: HandoutToastProps) {
  const { failure } = handout;
  // Another failure is another card: it comes in anew, is spoken and has its own eight seconds.
  return failure ? <FailureCard key={failure.n} handout={handout} failure={failure} testID={testID} /> : null;
}

function FailureCard({ handout, failure, testID }: { handout: Handout; failure: HandoutFailure; testID: string }) {
  const { wait, dismiss, open } = handout;
  const { m } = useI18n();
  const waitText = useWaitText();
  useForegroundTimeout(!wait.waiting, HANDOUT_TOAST_MS, dismiss);
  const print = failure.canOpenPrintVersion;
  const action = print || (failure.canRetry && !wait.waiting);
  return (
    <UndoToast
      text={failure.text}
      note={wait.waiting ? waitText.retryIn(wait.seconds) : undefined}
      undoLabel={action ? (print ? m.planner.lessonBoard.print : m.common.actions.retry) : undefined}
      onUndo={() => open(print ? { ...failure.request, format: 'html' } : failure.request)}
      onDismiss={dismiss}
      tone="error"
      testID={testID}
    />
  );
}

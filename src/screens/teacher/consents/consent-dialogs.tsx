import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

import { failedActionText, hasErrorCode, isNetworkError, isNotFoundError, qk, useApi } from '@/api';
import type { SchoolOffReason, StudentConsentView } from '@/api/types';
import { useI18n } from '@/i18n';
import { Dialog, Notice, Text, useStatusAnnouncement } from '@/ui';

import { ReasonGroup } from './reason-group';
import { invalidateAfterConsent } from './use-student-consent';

/** What is asked: turn the AI off for him, turn it on again, cancel what his parent has answered. */
export type ConsentQuestion = 'off' | 'on' | 'cancel';

export type ConsentDialogsProps = {
  question: ConsentQuestion | null;
  /** The answers the question is about; the page has read them before it can be asked. */
  consent: StudentConsentView | undefined;
  onClose: () => void;
  /** Done: the new state, for the banner of the card. */
  onDone: (consent: StudentConsentView) => void;
  /** `409 consentChanged`: somebody has answered meanwhile, and the page has read it again. */
  onChanged: () => void;
  /** The student is gone. */
  onMissing: () => void;
};

/** A question and the answers as they were when it was asked. */
type Asked = { question: ConsentQuestion; consent: StudentConsentView };

const OFF_REASONS: readonly SchoolOffReason[] = ['parent-asked', 'under-age'];

/** What was asked for has come true: only the answer to it was lost. */
function arrived({ question, consent: asked }: Asked, now: StudentConsentView | undefined): boolean {
  if (!now || now.id !== asked.id) return false;
  if (question === 'off') return now.actions.schoolOff !== null;
  if (question === 'on') return now.actions.schoolOff?.id !== asked.actions.schoolOff?.id;
  return now.actions.parentAnswerId !== asked.actions.parentAnswerId;
}

/**
 * The three questions of the «⋯» of a student's card (100 §6.2). Every line is a consequence, so none is a hint: what is erased, what comes back, that
 * the link is dead. For turning it off a reason has to be chosen — nothing is chosen for the teacher, and until then the button is off.
 */
export function ConsentDialogs({ question, consent, onClose, onDone, onChanged, onMissing }: ConsentDialogsProps) {
  const api = useApi();
  const queryClient = useQueryClient();
  const { dict, m } = useI18n();
  const t = dict.consent.teacher;
  const [reason, setReason] = useState<SchoolOffReason | null>(null);
  // «Выключить» was pressed with nothing chosen: the button is never grey without a word.
  const [asksReason, setAsksReason] = useState(false);
  useStatusAnnouncement(asksReason ? m.teacher.consents.pickReason : null);
  // Kept while a window slides away: its words do not change.
  const [asked, setAsked] = useState<Asked | null>(null);

  const settle = useMutation({
    /** `reason` — of turning it off; without one an answer is cancelled, the school's own or the parent's. */
    mutationFn: ({ asked: { question: what, consent: of }, reason: why }: { asked: Asked; reason: SchoolOffReason | null }) =>
      why !== null ? api.consent.turnStudentAiOff(of.id, why) : api.consent.cancelConsentAnswer(of.id, (what === 'on' ? of.actions.schoolOff?.id : of.actions.parentAnswerId) ?? ''),
    onSuccess: (next) => {
      queryClient.setQueryData(qk('consent', 'getStudentConsent', next.id), next);
      onDone(next);
      invalidateAfterConsent(queryClient);
    },
    onError: (failure) => {
      if (hasErrorCode(failure, 'consentChanged')) {
        invalidateAfterConsent(queryClient);
        onChanged();
      } else if (isNotFoundError(failure)) {
        void queryClient.invalidateQueries({ queryKey: qk('teacherStudents') });
        onMissing();
      } else if (isNetworkError(failure)) void queryClient.invalidateQueries({ queryKey: qk('consent', 'getStudentConsent') });
    },
  });
  const { isPending, error, mutate } = settle;
  // Only of this very question: the next one begins without the refusal of the last.
  const failed = settle.isError && settle.variables.asked === asked;

  // … and with nothing chosen.
  const [wasAsked, setWasAsked] = useState<ConsentQuestion | null>(null);
  if (question !== wasAsked) {
    setWasAsked(question);
    if (question !== null && consent) {
      setReason(null);
      setAsksReason(false);
      setAsked({ question, consent });
    }
  }

  const lost = failed && question !== null && asked !== null && arrived(asked, consent);
  useEffect(() => {
    // It closes the question, so it is said once.
    if (!lost || !consent) return;
    onDone(consent);
    invalidateAfterConsent(queryClient);
  }, [lost, consent, onDone, queryClient]);

  const actions = asked?.consent.actions;
  const name = (
    <Text variant="bodyStrong" testID="consent-question-name">
      {asked?.consent.name ?? ''}
    </Text>
  );
  const refusal = failed ? <Notice tone="error" text={failedActionText(error, t.failed)} testID="consent-question-error" /> : null;
  const confirm = () => {
    if (question === null || !asked) return;
    if (question === 'off' && reason === null) {
      setAsksReason(true);
      return;
    }
    mutate({ asked, reason: question === 'off' ? reason : null });
  };
  const common = { cancelLabel: t.keep, pendingLabel: t.saving, pending: isPending, tone: 'neutral', onConfirm: confirm, onCancel: onClose } as const;
  const words = m.teacher.consents.confirm;
  // His own «no» is in force: it is off already, and the title, the button and the row of the «⋯» say what is done to it in one word.
  const forbids = asked?.consent.ai === 'off';

  return (
    <>
      <Dialog {...common} visible={question === 'off' && asked !== null} title={forbids ? `${m.teacher.consents.forbid}?` : t.turnOffTitle} confirmLabel={forbids ? words.forbid : words.off} testID="consent-off-dialog">
        {name}
        <ReasonGroup
          label={m.teacher.consents.why}
          options={OFF_REASONS.map((value) => ({ value, label: t.offReasons[value] }))}
          value={reason}
          onChange={(next) => {
            setReason(next);
            setAsksReason(false);
          }}
          missing={asksReason ? m.teacher.consents.pickReason : null}
          disabled={isPending}
          testID="consent-off-reason"
        />
        <Text variant="small" color="textMuted">
          {`${t.eraseNote} ${t.offNote}`}
        </Text>
        {refusal}
      </Dialog>

      <Dialog {...common} visible={question === 'on' && asked !== null} title={t.turnOnTitle} confirmLabel={words.on} testID="consent-on-dialog">
        {name}
        {actions?.schoolOff ? (
          <Text variant="body" color="label">
            {t.turnOnNotes[actions.schoolOff.reason]}
          </Text>
        ) : null}
        {refusal}
      </Dialog>

      <Dialog {...common} visible={question === 'cancel' && asked !== null} title={t.cancelTitle} confirmLabel={words.cancel} testID="consent-cancel-dialog">
        {name}
        <Text variant="body" color="label">
          {t.cancelNote}
        </Text>
        {/* He had answered before: without this the earlier «нельзя» would look like a cancel that has failed. */}
        {actions?.cancelRestores ? (
          <Text variant="body" color="label" testID="consent-cancel-restores">
            {t.cancelRestores[actions.cancelRestores]}
          </Text>
        ) : null}
        {actions?.cancelErases ? (
          <Text variant="small" color="textMuted" testID="consent-cancel-erases">
            {t.eraseNote}
          </Text>
        ) : null}
        {refusal}
      </Dialog>
    </>
  );
}

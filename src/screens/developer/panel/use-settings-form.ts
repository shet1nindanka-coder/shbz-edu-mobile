import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { failedActionText, isNetworkError, qk, useApi } from '@/api';
import type { DeveloperPanelData, PhotoRetentionQuestion, RetentionConfirmation, SiteSettings } from '@/api/types';
import { useI18n } from '@/i18n';
import { useOnLeave } from '@/screens/teacher/students';
import { useKeptForm } from '@/services/kept-forms';

import type { PanelResult } from './result-line';
import { draftToSettings, invalidFields, isDraftDirty, isKeptSettings, NO_KEPT_SETTINGS, toDraft, type NumberSettingKey, type SettingsDraft } from './settings-form';
import { useRetryLock } from './use-retry-lock';

export type SettingsFormState = {
  draft: SettingsDraft;
  /** Numeric fields that cannot be saved as typed. */
  invalid: ReadonlySet<NumberSettingKey>;
  /** The form differs from the stored settings. */
  dirty: boolean;
  pending: boolean;
  /** Outcome of the last save; cleared by the next edit. */
  result: PanelResult | null;
  /**
   * A shorter term of the solution photos was sent: nothing is saved yet, the server asks first
   * (`PhotoRetentionDialog`). Not a failure: there is no result line for it.
   */
  question: PhotoRetentionQuestion | null;
  /** The question was answered «yes»: the same values go again with the term the person has just read. */
  confirmRetention: () => void;
  /** «Отмена»: nothing was done, the form keeps what was typed. */
  dismissRetention: () => void;
  /** Rate-limit wait after a refused save. */
  waitSeconds: number;
  set: <K extends keyof SettingsDraft>(key: K, value: SettingsDraft[K]) => void;
  reset: () => void;
  save: () => void;
};

/**
 * State of the Settings tab (07 §1.9, §4.5). It lives in the screen, not in the tab, so the sticky save
 * bar and the form share it and an unfinished edit survives a look at another inner tab; one at «Журнал» or «Статистика» too, which are
 * pages of their own (`useKeptForm`, in memory).
 *
 * Until the first edit the form follows the server (a background refresh updates it); after it the typed
 * values win until they are saved or discarded. A save sends all 29 values, like the site's form, and the
 * form then shows the values the server really stored (it clamps). A shorter term of the solution photos is
 * asked about first (95-sync-developer C5): the values that were sent wait for the answer, the form is locked
 * by the dialog over it.
 */
export function useSettingsForm(settings: SiteSettings | undefined): SettingsFormState | null {
  const api = useApi();
  const queryClient = useQueryClient();
  const { m } = useI18n();
  const kept = useKeptForm({ member: 'developer', name: 'settings' }, { empty: NO_KEPT_SETTINGS, isForm: isKeptSettings, isEmpty: (form) => form.draft === null });
  const stored = settings ? JSON.stringify(settings) : null;
  // Typed since the panel was opened: such a form stands when the stored values change under it, as it always did.
  const [here, setHere] = useState(false);
  useOnLeave(() => setHere(false));
  const edited = here || kept.value.over === stored ? kept.value.draft : null;
  const setEdited = (draft: SettingsDraft | null) => {
    setHere(draft !== null);
    if (draft !== null && stored !== null) kept.change(() => ({ draft, over: stored }));
    else kept.forget();
  };
  const [result, setResult] = useState<PanelResult | null>(null);
  // The sent values and the question the server answered them with.
  const [asked, setAsked] = useState<{ values: SiteSettings; question: PhotoRetentionQuestion } | null>(null);
  const lock = useRetryLock();

  const save = useMutation({
    mutationFn: ({ values, confirmation }: { values: SiteSettings; confirmation?: RetentionConfirmation }) =>
      api.developer.saveSettings(values, confirmation),
    onSuccess: (answer, { values }) => {
      if (answer.retention) {
        // Also after a confirmed save: the term confirmed did not match any more, so the question comes again.
        setAsked({ values, question: answer.retention });
        setResult(null);
        return;
      }
      setAsked(null);
      setResult({ ok: answer.ok, message: answer.message });
      lock.lockFor(null);
      if (!answer.ok) return;
      queryClient.setQueryData<DeveloperPanelData>(qk('developer', 'getPanel'), (panel) =>
        panel ? { ...panel, settings: answer.settings } : panel,
      );
      setEdited(null);
      // Settings switch features on and off for every role's screens (availability flags, photo limits,
      // the login help line): everything cached is stale now.
      void queryClient.invalidateQueries();
    },
    onError: (error) => {
      setAsked(null);
      setResult({ ok: false, message: failedActionText(error, m.common.errors.generic) });
      if (isNetworkError(error)) void queryClient.invalidateQueries({ queryKey: qk('developer', 'getPanel') });
      lock.lockFor(error);
    },
  });

  if (!settings) return null;
  const draft = edited ?? toDraft(settings);
  const invalid = new Set(invalidFields(draft));

  return {
    draft,
    invalid,
    dirty: edited !== null && isDraftDirty(edited, settings),
    pending: save.isPending,
    result,
    waitSeconds: lock.seconds,
    set: (key, value) => {
      setEdited({ ...draft, [key]: value });
      setResult(null);
    },
    reset: () => {
      setEdited(null);
      setResult(null);
    },
    save: () => {
      const values = draftToSettings(draft);
      if (values && !save.isPending) save.mutate({ values });
    },
    question: asked?.question ?? null,
    confirmRetention: () => {
      if (asked && !save.isPending) save.mutate({ values: asked.values, confirmation: { confirmedRetentionDays: asked.question.days } });
    },
    dismissRetention: () => setAsked(null),
  };
}

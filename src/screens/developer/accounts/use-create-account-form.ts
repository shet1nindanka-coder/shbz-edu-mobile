import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';

import { failedActionText, hasErrorCode, isNetworkError, qk, useApi } from '@/api';
import type { AccountCreateInput, CreatedAccount } from '@/api/types';
import { useRetryWait } from '@/components/retry-wait';
import { shortPassword } from '@/domain/short-password';
import { useI18n } from '@/i18n';
import { secureRandomInt, shouldSuggestPassword, suggestedPassword, type CreatedCredentials } from '@/screens/teacher/students';

import { canSubmitAccountForm, type AccountRole } from './accounts-logic';

export type CreateAccountFormOptions = {
  /** The account exists; the caller shows the credentials once (the password is not stored anywhere). */
  onCreated: (account: CreatedAccount, credentials: CreatedCredentials) => void;
};

/**
 * State of the "new account" form (docs/spec/04-teacher-students.md S9a, §3.7; 91-sync-developer C2): a
 * student (shared — no owner) or a teacher; name, login and a password in plain text — the developer passes it
 * on. A short password («beho6245», `shortPassword`) is offered when the empty field gets focus.
 *
 * The state lives outside the fields so the same form is a sheet on a phone and a panel on a tablet, and
 * the typed values survive closing the sheet by accident. After a success the fields are cleared while the
 * role stays — accounts are usually created in a row.
 */
export function useCreateAccountForm({ onCreated }: CreateAccountFormOptions) {
  const api = useApi();
  const queryClient = useQueryClient();
  const { m } = useI18n();
  const [role, setRole] = useState<AccountRole>('STUDENT');
  const [name, setName] = useState('');
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  const [suggestion, setSuggestion] = useState<string | null>(null);
  const [suggestOpen, setSuggestOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  // `409 exists` is about one field: shown under the login until it is edited.
  const [loginError, setLoginError] = useState<string | null>(null);
  const limit = useRetryWait();

  const isStudent = role === 'STUDENT';
  const values = { role, name, login, password };

  // The keyboard's "send" bypasses Button's press guard: one request at a time, set before mutate.
  const inFlight = useRef(false);
  const create = useMutation({
    mutationFn: (input: AccountCreateInput) => api.accounts.createAccount(input),
    onSuccess: ({ account }, input) => {
      setName('');
      setLogin('');
      setPassword('');
      setSuggestion(null);
      setSuggestOpen(false);
      setFormError(null);
      setLoginError(null);
      // Name and login as the server normalised them: exactly what the person will sign in with.
      onCreated(account, {
        name: account.name,
        login: account.email,
        password: input.password,
        ...(account.role === 'STUDENT' ? { studentId: account.id } : null),
        ...(account.parentLink ? { parent: { studentId: account.id, link: account.parentLink } } : null),
      });
    },
    onError: (error) => {
      limit.note(error);
      const text = failedActionText(error, m.accounts.create.failed);
      if (hasErrorCode(error, 'exists')) {
        setLoginError(text);
        setFormError(null);
      } else {
        // invalidData, rateLimited, saveFailed, serviceUnavailable, network: the input stays as typed.
        setFormError(text);
        // Only the answer may have been lost: the list behind then has the account, and the next press will say that the login is taken.
        if (isNetworkError(error)) void queryClient.invalidateQueries({ queryKey: qk('accounts') });
      }
    },
    onSettled: () => {
      inFlight.current = false;
    },
  });

  const pending = create.isPending;
  const canSubmit = canSubmitAccountForm(values) && !pending && !limit.waiting;

  const submit = () => {
    if (!canSubmit || inFlight.current) return;
    inFlight.current = true;
    setFormError(null);
    setLoginError(null);
    create.mutate({ role, name, login, password });
  };

  return {
    role,
    isStudent,
    name,
    login,
    password,
    suggestion: suggestion && suggestOpen ? suggestion : null,
    formError,
    loginError,
    limit,
    pending,
    canSubmit,
    submit,
    changeRole: (next: AccountRole) => {
      setRole(next);
      setFormError(null);
    },
    changeName: (value: string) => {
      setName(value);
      // Offered anew on the next focus: the name may have become the very word of the suggestion.
      setSuggestOpen(false);
    },
    changeLogin: (value: string) => {
      setLogin(value);
      setLoginError(null);
      // The row may stand open while he corrects the login.
      setSuggestion((current) => current && suggestedPassword(current, { name, login: value }, secureRandomInt));
    },
    changePassword: (value: string) => {
      setPassword(value);
      setSuggestOpen(false);
    },
    /** The empty password field got the focus: offer a password, the same one while it is no word of the name or the login. */
    offerSuggestion: () => {
      if (!shouldSuggestPassword(values)) return;
      setSuggestion((current) => suggestedPassword(current, { name, login }, secureRandomInt));
      setSuggestOpen(true);
    },
    pickSuggestion: (value: string) => {
      setPassword(value);
      setSuggestOpen(false);
      setFormError(null);
    },
    anotherSuggestion: () => setSuggestion(shortPassword({ name, login }, secureRandomInt)),
    closeSuggestion: () => setSuggestOpen(false),
  };
}

export type CreateAccountForm = ReturnType<typeof useCreateAccountForm>;

// Pure rules of the "add a student" and "reset password" forms (docs/spec/04-teacher-students.md S2a, D2).
// The same checks run again in the API; these only decide what the form shows and when it may be sent.
// No React, no React Native — unit-tested in tests/teacher-students.test.ts.
import type { RandomIntSource } from '@/domain/password-generate';
import { isPasswordFromName, validatePasswordStrength, type PasswordProblem } from '@/domain/password-policy';
import { shortPassword } from '@/domain/short-password';

export type StudentFormValues = { name: string; login: string; password: string };

/**
 * The line under a password field: nothing while empty, the first policy problem — of the three plain rules it shows all, whichever is
 * broken (`PasswordFeedback`) —, or "looks good". `fromName` — the site's `common`, when
 * the reason is the name or the login: «слишком распространён» of «roman2026» did not say what to change (разработчик).
 */
export type PasswordFeedback = { kind: 'empty' } | { kind: 'ok' } | { kind: 'problem'; problem: PasswordProblem | 'fromName' };

/**
 * Whose password it is, as far as the form knows: one made from the name or the login («Smirnova-472») is refused — the
 * surname is known to the whole class.
 */
export type PasswordOwner = { name: string; login?: string };

export function passwordFeedback(password: string, owner?: PasswordOwner): PasswordFeedback {
  if (password.length === 0) return { kind: 'empty' };
  const person = owner ? { name: owner.name, login: owner.login ?? '' } : undefined;
  const problem = validatePasswordStrength(password, person);
  if (!problem) return { kind: 'ok' };
  return { kind: 'problem', problem: problem === 'common' && person && isPasswordFromName(password, person) ? 'fromName' : problem };
}

/** A password may be sent when it is not empty and passes the policy. */
export function canSubmitPassword(password: string, owner?: PasswordOwner): boolean {
  return passwordFeedback(password, owner).kind === 'ok';
}

/** "Add student" is enabled when name and login are not blank and the password passes the policy. */
export function canSubmitStudentForm(values: StudentFormValues): boolean {
  return values.name.trim().length > 0 && values.login.trim().length > 0 && canSubmitPassword(values.password, { name: values.name, login: values.login });
}

/**
 * The password suggestion is offered when the password field is focused while it is still empty and both
 * name and login are filled in — neither of them may be in it.
 */
export function shouldSuggestPassword(values: StudentFormValues): boolean {
  return values.password.length === 0 && values.name.trim().length > 0 && values.login.trim().length > 0;
}

/**
 * [MOBILE] (102 · 8.1) The suggestion of a form while the name and the login are typed: once drawn it stays, whatever is typed — it holds no name that
 * could change —, until the name or the login has become that very word («vera6245», and then «Вера» is typed): the form would refuse it.
 */
export function suggestedPassword(shown: string | null, owner: { name: string; login: string }, randomInt: RandomIntSource): string {
  return shown !== null && !isPasswordFromName(shown, owner) ? shown : shortPassword(owner, randomInt);
}

/** The teacher's form (the site's `StudentCreateForm`, 01.12.2026): first and last name; login and password fill in. */
export type TeacherStudentFormValues = { firstName: string; lastName: string; login: string; password: string };

/**
 * «Добавить ученика» is enabled when both names and the login are not blank and the password passes the
 * policy. An empty password is fine: one is drawn at the moment of sending, as on the site (the surname field
 * never lost focus before «Готово»).
 */
export function canSubmitTeacherStudentForm(values: TeacherStudentFormValues): boolean {
  return (
    values.firstName.trim().length > 0 &&
    values.lastName.trim().length > 0 &&
    values.login.trim().length > 0 &&
    (values.password.length === 0 || canSubmitPassword(values.password, { name: `${values.firstName} ${values.lastName}`, login: values.login }))
  );
}

import { passwordProblemText, type PasswordProblem } from '@/domain/password-policy';
import { useI18n } from '@/i18n';
import { Text, useAnnounce, useStatusAnnouncement } from '@/ui';

import { passwordFeedback, type PasswordOwner } from './account-form';

export type PasswordFeedbackProps = {
  password: string;
  /** Whose password it is: one made from the name or the login is refused. */
  owner?: PasswordOwner;
  /** Spoken when the password passes the policy (the two forms word it differently). */
  okText: string;
  testID?: string;
};

/** What the whole of a password has to be: said at once and as one line, or a teacher mends the length to be told about the letters. */
const RULES: readonly PasswordProblem[] = ['tooShort', 'noLetter', 'noDigit'];
const isRule = (problem: PasswordProblem) => RULES.includes(problem);

/**
 * Live line under a password field (docs/spec/04-teacher-students.md S2a, D2; policy §4.7), in red: the rules, the same line until the
 * password fits them, or what else is wrong with it — a common one, one made from the name. A password that passes shows nothing — the
 * submit button unlocks (docs/design/glass-over-paper.md §1a: limits are said when they are broken) — and a screen reader is told it fits.
 */
export function PasswordFeedback({ password, owner, okText, testID }: PasswordFeedbackProps) {
  const { dict, m } = useI18n();
  const feedback = passwordFeedback(password, owner);
  const problem =
    feedback.kind !== 'problem'
      ? null
      : feedback.problem === 'fromName'
        ? m.accounts.passwordFromName
        : isRule(feedback.problem)
          ? m.accounts.passwordRules
          : passwordProblemText(feedback.problem, dict.passwordPolicy);
  // VoiceOver hears it when it changes, not at every letter (Android: live region).
  useAnnounce(problem);
  // Nothing is mounted for a fitting password, so both platforms get an explicit announcement.
  useStatusAnnouncement(feedback.kind === 'ok' ? okText : null);
  if (problem === null) return null;
  return (
    <Text variant="captionMedium" color="dangerSolid" accessibilityRole="alert" accessibilityLiveRegion="polite" testID={testID}>
      {problem}
    </Text>
  );
}

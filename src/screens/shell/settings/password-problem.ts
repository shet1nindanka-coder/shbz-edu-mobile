// What is wrong with the form of a new password before anything is sent. No React: unit-tested in tests/shell-logic.test.ts.
import { isPasswordFromName, validatePasswordStrength, type PasswordProblem } from "@/domain/password-policy";

export type PasswordFormField = "current" | "new" | "repeat";

export type PasswordFormProblem = {
  /** The field it is about: it takes the cursor. */
  field: PasswordFormField;
  /** `fromName` — the site's `common`, when the reason is the person's own name or login. */
  reason: PasswordProblem | "currentEmpty" | "fromName" | "repeatEmpty" | "mismatch";
};

/**
 * The first thing that is wrong, in the order of the fields. Null — the form can be sent.
 */
// SPEC-GAP: 90-addendum-6 §7.2 checks the shape of all three fields at once and answers with one text about the new password: it was
// shown when the current one was empty (Тимур, Вера). The server's order and its answers are unchanged.
export function passwordFormProblem(
  form: { currentPassword: string; newPassword: string; confirmPassword: string },
  owner: { name: string; login: string },
): PasswordFormProblem | null {
  if (!form.currentPassword) return { field: "current", reason: "currentEmpty" };
  const weak = validatePasswordStrength(form.newPassword, owner);
  if (weak) return { field: "new", reason: weak === "common" && isPasswordFromName(form.newPassword, owner) ? "fromName" : weak };
  if (!form.confirmPassword) return { field: "repeat", reason: "repeatEmpty" };
  return form.newPassword === form.confirmPassword ? null : { field: "repeat", reason: "mismatch" };
}

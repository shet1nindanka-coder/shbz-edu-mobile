import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { View, type TextInputInstance } from 'react-native';

import { errorText, hasErrorCode, useApi } from '@/api';
import type { StudentCreateInput } from '@/api/types';
import { RetryWaitLine, useRetryWait } from '@/components/retry-wait';
import { composeStudentName, suggestStudentLogin } from '@/domain/login-suggest';
import { generatePasswordFromName } from '@/domain/password-generate';
import { MAX_PASSWORD_LENGTH } from '@/domain/password-policy';
import { MAX_LOGIN_LENGTH, MAX_USER_NAME_LENGTH } from '@/domain/text';
import { useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { BottomSheet, Button, Notice, Text, TextButton, TextField } from '@/ui';

import { canSubmitTeacherStudentForm } from './account-form';
import type { CreatedCredentials } from './credentials-sheet';
import { invalidateStudents } from './invalidate-students';
import { PasswordFeedback } from './password-feedback';
import { secureRandomInt } from './secure-random';

export type CreateStudentSheetProps = {
  visible: boolean;
  onClose: () => void;
  /** The account exists; the caller shows the credentials once (the password is not stored anywhere). */
  onCreated: (credentials: CreatedCredentials) => void;
  /** After the exit animation: the caller opens the credentials sheet only now. */
  onClosed?: () => void;
};

/** Half of the stored name for each part, as the site's form limits them. */
const NAME_PART_MAX = Math.floor(MAX_USER_NAME_LENGTH / 2);

/**
 * "Add a student" (the site's `StudentCreateForm`, owner decision 01.12.2026): the teacher types the first
 * and the last name; the login («фамилия.имя» in Latin letters) and a readable password fill themselves in
 * and can be corrected. A suggested login that is taken is replaced by the server with a numbered one
 * (`loginAuto`), so the credentials sheet shows the FINAL login. «Другой» builds another password. The
 * password stays plain text on purpose: the teacher dictates it.
 *
 * The typed values survive closing the sheet by accident; they are cleared only after a success.
 */
export function CreateStudentSheet({ visible, onClose, onCreated, onClosed }: CreateStudentSheetProps) {
  const styles = useStyles();
  const api = useApi();
  const queryClient = useQueryClient();
  const { dict, m } = useI18n();
  const t = dict.students.createForm;
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  // Until the teacher edits a field, it follows the name.
  const [loginEdited, setLoginEdited] = useState(false);
  const [passwordEdited, setPasswordEdited] = useState(false);
  // The name the suggested password was built for: its random tail does not change on every letter.
  const passwordSource = useRef('');
  const [formError, setFormError] = useState<string | null>(null);
  // `409 exists` is about one field: shown under the login until it is edited.
  const [loginError, setLoginError] = useState<string | null>(null);
  const limit = useRetryWait();
  const lastNameRef = useRef<TextInputInstance>(null);
  const fullName = composeStudentName(firstName, lastName);

  const changeName = (nextFirst: string, nextLast: string) => {
    setFirstName(nextFirst);
    setLastName(nextLast);
    if (!loginEdited) {
      setLogin(composeStudentName(nextFirst, nextLast) ? suggestStudentLogin(nextFirst, nextLast, secureRandomInt) : '');
      setLoginError(null);
    }
  };

  /** Suggests a password for the current name; a ready one for the same name is kept. */
  const suggestPassword = (force = false): string => {
    if (!fullName || (passwordEdited && !force)) return password;
    if (!force && passwordSource.current === fullName && password) return password;
    const next = generatePasswordFromName(fullName, secureRandomInt);
    passwordSource.current = fullName;
    setPassword(next);
    setPasswordEdited(false);
    return next;
  };

  const reset = () => {
    setFirstName('');
    setLastName('');
    setLogin('');
    setPassword('');
    setLoginEdited(false);
    setPasswordEdited(false);
    passwordSource.current = '';
    setFormError(null);
    setLoginError(null);
  };

  // The keyboard's "send" bypasses Button's press guard: one request at a time, set before mutate.
  const inFlight = useRef(false);
  const create = useMutation({
    mutationFn: (input: StudentCreateInput) => api.teacherStudents.createStudent(input),
    onSuccess: ({ student }, input) => {
      reset();
      invalidateStudents(queryClient);
      // The FINAL login (a taken suggestion got a number): exactly what the student will sign in with.
      onCreated({ name: student.name, login: student.email, password: input.password });
    },
    onError: (error) => {
      limit.note(error);
      const text = errorText(error, dict.students.actions.createStudent.save);
      if (hasErrorCode(error, 'exists')) {
        setLoginError(text);
        setFormError(null);
      } else {
        // invalidData, rateLimited, saveFailed, serviceUnavailable, network: the input stays as typed.
        setFormError(text);
      }
    },
    onSettled: () => {
      inFlight.current = false;
    },
  });

  const canSubmit = canSubmitTeacherStudentForm({ firstName, lastName, login, password }) && !create.isPending && !limit.waiting;

  const submit = () => {
    if (!canSubmit || inFlight.current) return;
    // «Готово» in the surname field: the field never lost focus, the password may not be there yet.
    const finalPassword = password || suggestPassword();
    if (!finalPassword) return;
    inFlight.current = true;
    setFormError(null);
    setLoginError(null);
    create.mutate({ name: fullName, login, password: finalPassword, ...(loginEdited ? null : { loginAuto: true }) });
  };

  const close = () => {
    if (!create.isPending) onClose();
  };

  return (
    <BottomSheet
      visible={visible}
      onClose={close}
      onClosed={onClosed}
      closeLabel={m.common.actions.close}
      title={dict.students.list.addStudent}
      dismissible={!create.isPending}
      testID="create-student-sheet"
      footer={
        <Button
          // The sheet's title already says «Добавить ученика»: the button is the verb.
          label={create.isPending ? t.creating : dict.planner.common.add}
          accessibilityLabel={create.isPending ? t.creating : t.submit}
          leftIcon="userPlus"
          size="lg"
          fullWidth
          loading={create.isPending}
          disabled={!canSubmit}
          onPress={submit}
          testID="create-student-submit"
        />
      }
    >
      <View style={styles.form}>
        <Text variant="small" color="textMuted" testID="create-student-hint">
          {t.autoHint}
        </Text>
        <TextField
          label={t.firstName}
          value={firstName}
          onChangeText={(value) => changeName(value, lastName)}
          onBlur={() => suggestPassword()}
          autoComplete="off"
          textContentType="givenName"
          autoCapitalize="words"
          maxLength={NAME_PART_MAX}
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() => lastNameRef.current?.focus()}
          disabled={create.isPending}
          testID="create-student-first-name"
        />
        <TextField
          ref={lastNameRef}
          label={t.lastName}
          value={lastName}
          onChangeText={(value) => changeName(firstName, value)}
          onBlur={() => suggestPassword()}
          autoComplete="off"
          textContentType="familyName"
          autoCapitalize="words"
          maxLength={NAME_PART_MAX}
          returnKeyType="done"
          onSubmitEditing={submit}
          disabled={create.isPending}
          testID="create-student-last-name"
        />
        <TextField
          label={t.login}
          value={login}
          placeholder={t.autoPlaceholder}
          onChangeText={(value) => {
            setLogin(value);
            // Cleared completely: the login follows the name again.
            setLoginEdited(value !== '');
            setLoginError(null);
          }}
          error={loginError}
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          spellCheck={false}
          autoComplete="off"
          textContentType="none"
          maxLength={MAX_LOGIN_LENGTH}
          disabled={create.isPending}
          testID="create-student-login"
        />
        <View style={styles.password}>
          <TextField
            label={t.password}
            value={password}
            placeholder={t.autoPlaceholder}
            onChangeText={(value) => {
              setPassword(value);
              setPasswordEdited(value !== '');
            }}
            onFocus={() => suggestPassword()}
            // Plain text on purpose (the teacher dictates it), and nothing may offer to save or fill it.
            autoCapitalize="none"
            autoCorrect={false}
            spellCheck={false}
            autoComplete="off"
            textContentType="none"
            importantForAutofill="no"
            maxLength={MAX_PASSWORD_LENGTH}
            returnKeyType="done"
            onSubmitEditing={submit}
            disabled={create.isPending}
            testID="create-student-password"
          />
          <View style={styles.passwordFoot}>
            <View style={styles.feedback}>
              <PasswordFeedback password={password} okText={t.passwordOk} testID="create-student-password-feedback" />
            </View>
            <TextButton
              label={t.anotherPassword}
              disabled={!fullName || create.isPending}
              onPress={() => suggestPassword(true)}
              testID="create-student-another-password"
            />
          </View>
        </View>
        {formError ? <Notice tone="error" text={formError} testID="create-student-error" /> : null}
        {/* Outside the error: editing a field clears the error, the lock stays. */}
        <RetryWaitLine wait={limit} testID="create-student-wait" />
      </View>
    </BottomSheet>
  );
}

const useStyles = makeStyles((t) => ({
  form: { gap: t.space.field, paddingBottom: t.space.md },
  password: { gap: t.space.sm },
  passwordFoot: { flexDirection: 'row', alignItems: 'flex-start', gap: t.space.md },
  feedback: { flex: 1, minWidth: 0 },
}));

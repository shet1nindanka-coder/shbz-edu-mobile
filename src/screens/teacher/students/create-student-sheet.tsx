import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { View, type TextInputInstance } from 'react-native';

import { failedActionText, hasErrorCode, isNetworkError, useApi } from '@/api';
import type { StudentCreateInput } from '@/api/types';
import { RetryWaitLine, useRetryWait } from '@/components/retry-wait';
import { composeStudentName, suggestStudentLogin } from '@/domain/login-suggest';
import { createPasswordSeed, passwordFromSeed, type PasswordSeed } from '@/domain/password-generate';
import { MAX_PASSWORD_LENGTH } from '@/domain/password-policy';
import { MAX_LOGIN_LENGTH, MAX_USER_NAME_LENGTH } from '@/domain/text';
import { useI18n } from '@/i18n';
import { Hint } from '@/providers';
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
 * "Add a student" (the site's `StudentCreateForm`, owner decisions 01.12 / 09.12.2026): the teacher types the
 * first and the last name; the login («фамилия.имя» in Latin letters) and a readable password fill themselves
 * in AS THE NAME IS TYPED and can be corrected. The password is built from one random `PasswordSeed` drawn when
 * the form is first used («Bekuma-4725», with the surname «Smirnova-beku4725»), so it does not jump on every
 * letter; «Другой пароль» draws a new seed. A password the teacher typed himself is not overwritten. A suggested
 * login that is taken is replaced by the server with a numbered one (`loginAuto`), so the credentials sheet
 * shows the FINAL login. The password stays plain text on purpose: the teacher dictates it. The name fields
 * show the «287 / 300» counter by themselves (`maxLength`).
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
  // The random part of the suggested password: drawn once, kept while the name is typed (`passwordFromSeed`).
  const passwordSeed = useRef<PasswordSeed | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  // `409 exists` is about one field: shown under the login until it is edited.
  const [loginError, setLoginError] = useState<string | null>(null);
  const limit = useRetryWait();
  const lastNameRef = useRef<TextInputInstance>(null);
  const fullName = composeStudentName(firstName, lastName);

  /**
   * The site's `passwordFor`: empty without a name; the surname enters the password only once it is typed
   * (else «Test-…» would turn into the surname later). The seed is drawn on first use.
   */
  const passwordFor = (nextFirst: string, nextLast: string): string => {
    if (!nextFirst.trim() && !nextLast.trim()) return '';
    passwordSeed.current ??= createPasswordSeed(secureRandomInt);
    return passwordFromSeed(nextLast.trim() ? composeStudentName(nextFirst, nextLast) : '', passwordSeed.current);
  };

  const changeName = (nextFirst: string, nextLast: string) => {
    setFirstName(nextFirst);
    setLastName(nextLast);
    if (!loginEdited) {
      setLogin(composeStudentName(nextFirst, nextLast) ? suggestStudentLogin(nextFirst, nextLast, secureRandomInt) : '');
      setLoginError(null);
    }
    if (!passwordEdited) setPassword(passwordFor(nextFirst, nextLast));
  };

  /** «Другой пароль»: a new random part for the same name; a typed password is replaced. */
  const anotherPassword = () => {
    passwordSeed.current = createPasswordSeed(secureRandomInt);
    setPassword(passwordFor(firstName, lastName));
    setPasswordEdited(false);
  };

  const reset = () => {
    setFirstName('');
    setLastName('');
    setLogin('');
    setPassword('');
    setLoginEdited(false);
    setPasswordEdited(false);
    passwordSeed.current = null;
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
      onCreated({
        name: student.name,
        login: student.email,
        password: input.password,
        studentId: student.id,
        ...(student.parentLink ? { parent: { studentId: student.id, link: student.parentLink } } : null),
      });
    },
    onError: (error) => {
      limit.note(error);
      const text = failedActionText(error, m.teacher.students.notCreated);
      // Perhaps only the answer was lost: then the list has the student.
      if (isNetworkError(error)) invalidateStudents(queryClient);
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
    // A password cleared by hand is suggested again on submit (the site's `password || passwordFor(…)`).
    const finalPassword = password || passwordFor(firstName, lastName);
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
      title={dict.students.list.newStudent}
      dismissible={!create.isPending}
      testID="create-student-sheet"
      footer={
        <Button
          // The sheet's title already says «Новый ученик»: the button is the verb.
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
        <Hint>
          <Text variant="small" color="textMuted" testID="create-student-hint">
            {t.autoHint}
          </Text>
        </Hint>
        <TextField
          label={t.firstName}
          value={firstName}
          onChangeText={(value) => changeName(value, lastName)}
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
              <PasswordFeedback password={password} owner={{ name: fullName, login }} okText={t.passwordOk} testID="create-student-password-feedback" />
            </View>
            <TextButton
              label={t.anotherPassword}
              disabled={!fullName || create.isPending}
              onPress={anotherPassword}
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
  form: { gap: t.space.field },
  password: { gap: t.space.sm },
  passwordFoot: { flexDirection: 'row', alignItems: 'flex-start', gap: t.space.md },
  feedback: { flex: 1, minWidth: 0 },
}));

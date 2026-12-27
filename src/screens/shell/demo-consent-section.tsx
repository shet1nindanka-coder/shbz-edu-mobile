import { useState } from 'react';
import { View } from 'react-native';

import { useI18n } from '@/i18n';
import { useSession, type MockControls, type getDemoBackend } from '@/providers';
import { makeStyles } from '@/theme';
import { Button, SectionCard, Segmented, Select, Switch, Text } from '@/ui';

type DemoBackend = NonNullable<ReturnType<typeof getDemoBackend>>;
type ParentAnswer = Parameters<DemoBackend['controls']['answerAsParent']>[1];
type ParentScript = MockControls['parentAnswer'];

const ANSWERS: { value: ParentAnswer; label: string }[] = [
  { value: 'withAi', label: 'With AI' },
  { value: 'withoutAi', label: 'Without AI' },
  { value: 'withdraw', label: 'Withdraw' },
];
const SCRIPTS: { value: ParentScript; label: string }[] = [
  { value: 'withAi', label: 'With AI' },
  { value: 'withoutAi', label: 'Without AI' },
  { value: 'silent', label: 'Nothing' },
];
const RESULTS = { saved: 'Saved.', missing: 'Missing: there is no link of his that works.', blocked: 'Blocked: from this browser a «no» of the parent cannot be lifted.' };

export type DemoConsentSectionProps = {
  backend: DemoBackend;
  parentAnswer: ParentScript;
  /** A control or the data has changed: the screen reads them again. */
  onChanged: () => void;
};

/**
 * «Consent to the AI» of «Demo data» (100 §4.4): the parent has no page here, so his answer is given from this section, by the same rules as the server's.
 * Developer-facing, in plain English like the rest of the screen. The link itself is never shown.
 */
export function DemoConsentSection({ backend, parentAnswer, onChanged }: DemoConsentSectionProps) {
  const styles = useStyles();
  const { m } = useI18n();
  const { user, refreshUser } = useSession();
  const { controls } = backend;
  const students = backend.backend.store.users.filter((entry) => entry.role === 'STUDENT').sort((left, right) => left.name.localeCompare(right.name, 'ru'));
  const [picked, setPicked] = useState<string | null>(null);
  const [answer, setAnswer] = useState<ParentAnswer>('withAi');
  const [ownBrowser, setOwnBrowser] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const student = students.find((entry) => entry.id === picked) ?? students.at(0);
  const staff = user !== null && user.role !== 'STUDENT';
  if (!student) return null;
  // Of an answer that is in force: there is nobody to write a withdrawal down to without one.
  const canWithdraw = controls.parentCanWithdraw(student.id);

  return (
    <SectionCard title="Consent to the AI">
      <View style={styles.stack}>
        <Select
          label="Student"
          options={students.map((entry) => ({ value: entry.id, label: `${entry.name} · ${entry.email}` }))}
          value={student.id}
          onChange={(value) => {
            setPicked(value);
            setResult(null);
          }}
          placeholder="Choose"
          closeLabel={m.common.actions.close}
          testID="demo-consent-student"
        />
        <Text variant="small" color="textMuted" testID="demo-consent-row">
          {`Row ${controls.consentRow(student.id)} of the table in 100 §4.1`}
        </Text>
        <Segmented fill options={ANSWERS.map((option) => (option.value === 'withdraw' ? { ...option, disabled: !canWithdraw } : option))} value={answer} onChange={setAnswer} accessibilityLabel="Answer of the parent" testID="demo-consent-answer" />
        <Switch trailing label="From the student's own browser" value={ownBrowser} onValueChange={setOwnBrowser} testID="demo-consent-own-browser" />
        <View style={styles.row}>
          <Button
            label="Answer as the parent"
            variant="outline"
            size="sm"
            disabled={answer === 'withdraw' && !canWithdraw}
            onPress={() => {
              setResult(RESULTS[controls.answerAsParent(student.id, answer, { studentDevice: ownBrowser })]);
              onChanged();
            }}
            testID="demo-consent-send"
          />
          <Button
            label="A week later"
            variant="outline"
            size="sm"
            onPress={() => {
              controls.consentWeekLater(student.id);
              setResult('The nightly sweep ran for this student with the clock a week ahead.');
              onChanged();
            }}
            testID="demo-consent-week"
          />
        </View>
        {result ? (
          <Text variant="small" testID="demo-consent-result">
            {result}
          </Text>
        ) : null}
        <Text variant="kickerSm">What the next parent says who gets a link (after 45 s)</Text>
        <Segmented
          fill
          options={SCRIPTS}
          value={parentAnswer}
          onChange={(value) => {
            controls.set('parentAnswer', value);
            onChanged();
          }}
          accessibilityLabel="Answer of the next parent"
          testID="demo-consent-script"
        />
        <Button
          label="Forget the rules this teacher has accepted"
          variant="outline"
          size="sm"
          wrapLabel
          disabled={!staff}
          onPress={() => {
            controls.forgetAcceptedTerms();
            // The rules stand under this page at once, not after the next request of the tree.
            void refreshUser();
          }}
          style={styles.button}
          testID="demo-forget-terms"
        />
      </View>
    </SectionCard>
  );
}

const useStyles = makeStyles((t) => ({
  stack: { gap: t.space.md },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space.sm },
  button: { alignSelf: 'flex-start' },
}));

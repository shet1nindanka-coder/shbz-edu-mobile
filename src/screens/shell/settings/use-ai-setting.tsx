import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type ReactElement } from 'react';
import { View } from 'react-native';

import { failedActionText, isNetworkError, qk, useApi } from '@/api';
import type { StudentAiConsent } from '@/api/types';
import { useAiConsent } from '@/components/ai-consent';
import { studentConsentLine } from '@/domain/consent-text';
import { keepWhen } from '@/domain/keep-together';
import { format, useI18n } from '@/i18n';
import { CONSENT_VERSION } from '@/lib/legal/documents/consent';
import { useAppNavigation, useRefetchOnFocus, useScreenFocused } from '@/navigation';
import { useCurrentUser } from '@/providers';
import { useNowTick } from '@/services/clock';
import { makeStyles, useTheme } from '@/theme';
import { BottomSheet, Button, Card, Notice, Skeleton, Text, TextButton } from '@/ui';

import { homeworkNames, isWithTeacherStill, photosForTeacher } from './ai-setting-model';

const KEY = qk('consent', 'getAiConsent');

export type AiSetting = {
  /** The student's card; null — another role, or his answer could not be read: then nothing is said about it. */
  card: ReactElement | null;
  /** The window that asks and the question before it is turned off: beside the `Screen` of the page, so that a turn of an iPad keeps them. */
  windows: ReactElement | null;
};

/**
 * The student's own word about the AI in his profile (100 §5.7; the site's `StudentAiSetting`): one sentence — whether it may check his work, and who
 * decided so — and, while nobody but himself is against it, one button. Allowing it is the window of `useAiConsent`; turning it off asks first and says
 * what goes. Of a parent and of a teacher he reads the decision, never a name. The sentence, the window and the question are LEGAL TEXTS.
 *
 * What becomes of his homeworks is said in the app's own words, apart from those: under the question — whose photos the teacher will check; in the
 * card, after he has turned it on and until he leaves the page — that what was sent without the AI waits for the teacher still, with the way there.
 */
export function useAiSetting(): AiSetting {
  const styles = useStyles();
  const theme = useTheme();
  const api = useApi();
  const queryClient = useQueryClient();
  const { dict, m, locale, zone } = useI18n();
  const t = dict.consent.student;
  const copy = m.shell.settings;
  const navigation = useAppNavigation();
  const isStudent = useCurrentUser().role === 'STUDENT';
  const [asking, setAsking] = useState(false);

  const query = useQuery({ queryKey: KEY, queryFn: () => api.consent.getAiConsent(), enabled: isStudent });
  // One entry with «дз»; the card does not wait for it.
  const homeworks = useQuery({
    queryKey: qk('studentWork', 'listHomeworks'),
    queryFn: ({ signal }) => api.studentWork.listHomeworks({ signal }),
    enabled: isStudent,
  });
  useRefetchOnFocus(isStudent ? [query, homeworks] : []);
  const consent = useAiConsent(query.data?.mode);
  const answeredAt = useNowTick(ANSWERED_TICK_MS);
  // One value for the sentence and for the button: his answer is known before it has been read again, and «выключена» stood over «Выключить» (Мария).
  const data: StudentAiConsent | undefined =
    query.data && consent.mode !== 'ask' && consent.mode !== query.data.mode
      ? { ...query.data, mode: consent.mode, state: consent.mode === 'on' ? 'ownYes' : 'ownNo', decidedAt: new Date(answeredAt).toISOString() }
      : query.data;
  // He has turned it on here, on this visit of the page.
  const focused = useScreenFocused();
  const [turnedOn, setTurnedOn] = useState(false);
  if (turnedOn && !focused) setTurnedOn(false);
  const assignments = homeworks.data?.assignments ?? [];
  const forTeacher = photosForTeacher(assignments);

  const turnOff = useMutation({
    mutationFn: async (): Promise<StudentAiConsent> => {
      try {
        return await api.consent.setAiConsent({ allow: false, version: CONSENT_VERSION });
      } catch (error) {
        // Only the answer may have been lost: when the server has what he pressed, it is written.
        const known = isNetworkError(error) ? await api.consent.getAiConsent().catch(() => null) : null;
        if (known?.mode !== 'off') throw error;
        return known;
      }
    },
    onSuccess: (answer) => {
      setTurnedOn(false);
      queryClient.setQueryData<StudentAiConsent>(KEY, answer);
      // Everything of his carries `aiMode`, and what the AI wrote about him will go.
      for (const member of ['studentWork', 'studentStudy'] as const) void queryClient.invalidateQueries({ queryKey: qk(member) });
    },
    onSettled: () => setAsking(false),
  });

  const turnOn = async () => {
    turnOff.reset();
    if ((await consent.ask()) !== 'on') return;
    // The sentence changes with the button, not when it has been read again (the window has asked for that).
    queryClient.setQueryData<StudentAiConsent>(KEY, (known) =>
      known && known.mode !== 'on' ? { ...known, mode: 'on', state: 'ownYes', decidedAt: new Date().toISOString() } : known,
    );
    setTurnedOn(true);
    void queryClient.invalidateQueries({ queryKey: KEY });
  };

  if (!isStudent) return { card: null, windows: null };
  const on = data?.mode === 'on';
  return {
    card: data ? (
      <Card style={styles.card} testID="settings-ai">
        <Text color="label" testID="settings-ai-state">
          {keepWhen(studentConsentLine(data, dict.consent.settings, locale, zone))}
        </Text>
        {data.canChange ? (
          <Button
            label={on ? t.turnOff : t.turnOn}
            variant="outline"
            wrapLabel
            onPress={on ? () => setAsking(true) : () => void turnOn()}
            style={styles.button}
            testID={on ? 'settings-ai-off' : 'settings-ai-on'}
          />
        ) : null}
        {on && turnedOn && isWithTeacherStill(assignments) ? (
          <View testID="settings-ai-waiting">
            <Text variant="small" color="textMuted" accessibilityLiveRegion="polite">
              {copy.aiOnWaiting}
            </Text>
            <TextButton label={m.shell.tabs.homeworks} onPress={() => navigation.open({ screen: 'student.homeworks' })} style={styles.link} testID="settings-ai-homeworks" />
          </View>
        ) : null}
        {turnOff.isError ? <Notice tone="error" text={failedActionText(turnOff.error, t.failed)} testID="settings-ai-error" /> : null}
      </Card>
    ) : query.isPending && query.fetchStatus === 'fetching' ? (
      // Its place is kept: the switches under it do not go down from under the finger.
      <Card style={styles.card} testID="settings-ai-loading">
        <Skeleton height={theme.typography.body.lineHeight} />
        <Skeleton height={theme.typography.body.lineHeight} width="60%" index={1} />
        <Skeleton height={theme.sizes.button} width="70%" radius="md" index={2} />
      </Card>
    ) : null,
    windows: (
      <>
        {consent.sheet}
        <BottomSheet
          visible={asking}
          onClose={() => setAsking(false)}
          closeLabel={t.turnOffKeep}
          title={t.turnOffTitle}
          dismissible={!turnOff.isPending}
          scrimGuardMs={DOUBLE_TAP_MS}
          testID="settings-ai-off-confirm"
          footer={
            // One under the other: the words of the second one are a whole line.
            <View style={styles.answers}>
              <Button label={t.turnOffKeep} variant="outline" fullWidth disabled={turnOff.isPending} onPress={() => setAsking(false)} testID="settings-ai-keep" />
              <Button
                label={turnOff.isPending ? t.turningOff : t.turnOff}
                variant="dark"
                fullWidth
                wrapLabel
                loading={turnOff.isPending}
                onPress={() => turnOff.mutate()}
                testID="settings-ai-off-confirmed"
              />
            </View>
          }
        >
          <View style={styles.effects}>
            {[t.turnOffEffect, t.turnOffErased, t.turnOffSent].map((effect) => (
              <Text key={effect} color="label">
                {effect}
              </Text>
            ))}
          </View>
          {forTeacher.length > 0 ? (
            // Not of the legal text over it: a line of the app about these very homeworks.
            <Text color="label" style={styles.photos} testID="settings-ai-photos">
              {format(copy.aiOffPhotos, { homeworks: homeworkNames(forTeacher, copy.aiOffPhotosMore, locale) })}
            </Text>
          ) : null}
        </BottomSheet>
      </>
    ),
  };
}

/** The day of an answer that has just been given. */
const ANSWERED_TICK_MS = 60_000;

/** The second tap of a double tap on the button that opened the question (as `Dialog`). */
const DOUBLE_TAP_MS = 400;

const useStyles = makeStyles((t) => ({
  card: { gap: t.space.md },
  button: { alignSelf: 'flex-start' },
  link: { alignSelf: 'flex-start' },
  effects: { gap: t.space.sm },
  photos: { marginTop: t.space.lg },
  answers: { gap: t.space.sm },
}));

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { View } from 'react-native';

import { failedActionText, qk, useApi } from '@/api';
import { useI18n } from '@/i18n';
import { useCurrentUser } from '@/providers';
import { makeStyles } from '@/theme';
import { Button, Text } from '@/ui';

import { invalidateAfterConsent } from '../consents/use-student-consent';
import { schoolOffLine } from '../consents/words';

/**
 * «Если ученику нет 14 лет, выключите ему нейросеть» of the window of a new student, with the button that does it: the note stood under the message,
 * out of sight, and sent the teacher to another page (Светлана, round 9). The account is a minute old: nothing is erased by it, and the note itself is
 * the question. «Включить нейросеть» on his card takes it back. Not a hint: nobody but the teacher knows the age.
 */
export function UnderAge({ studentId }: { studentId: string }) {
  const styles = useStyles();
  const api = useApi();
  const queryClient = useQueryClient();
  const { dict, m, locale, zone } = useI18n();
  const viewer = useCurrentUser().name;
  const t = dict.consent.teacher;
  const off = useMutation({
    mutationFn: () => api.consent.turnStudentAiOff(studentId, 'under-age'),
    onSuccess: (next) => {
      queryClient.setQueryData(qk('consent', 'getStudentConsent', next.id), next);
      invalidateAfterConsent(queryClient);
    },
  });
  if (off.data) {
    return (
      <Text variant="small" color="label" accessibilityLiveRegion="polite" testID="credentials-ai-off">
        {schoolOffLine(off.data, { texts: t, own: m.teacher.consents, viewer, locale, zone, now: off.submittedAt })}
      </Text>
    );
  }
  return (
    <View style={styles.block}>
      <Text variant="small" color="textMuted" testID="credentials-under-age">
        {t.underAgeNote}
      </Text>
      <Button label={t.turnOff} variant="outline" size="sm" loading={off.isPending} onPress={() => off.mutate()} testID="credentials-turn-off" style={styles.button} />
      {off.isError ? (
        <Text variant="smallMedium" color="redText" accessibilityLiveRegion="polite" testID="credentials-turn-off-error">
          {failedActionText(off.error, t.failed)}
        </Text>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  block: { gap: t.space.xs },
  button: { alignSelf: 'flex-start' },
}));

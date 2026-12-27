import { View } from 'react-native';

import type { StudentConsentRow } from '@/api/types';
import { format, useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { Button, ListRow, Notice, Text } from '@/ui';

import type { SendConsent } from './use-send-consent';
import { waitsForTeacher } from './words';

export type ConsentFooterProps = { row: StudentConsentRow; send: SendConsent; onSummary: () => void };

/**
 * Pinned under the message: the button — the main one while the next move is the teacher's, there after an answer, too — and the way to the
 * student's card, where the rare things are: turning the AI off for him, cancelling an answer.
 */
export function ConsentFooter({ row, send, onSummary }: ConsentFooterProps) {
  const styles = useStyles();
  const { dict, m } = useI18n();
  return (
    <View style={styles.footer}>
      {/* Over the button, which stands on the lower edge: it does not move. */}
      {send.error ? <Notice tone="error" text={send.error} testID="consent-send-error" /> : null}
      {send.copied ? (
        <Text variant="small" color="textMuted" accessibilityLiveRegion="polite" testID="consent-copied">
          {send.copied}
        </Text>
      ) : null}
      <Button
        label={send.label}
        leftIcon={send.icon}
        variant={waitsForTeacher(row.parent) ? 'primary' : 'outline'}
        size="lg"
        fullWidth
        // The panel of an upright iPad is narrow, and «Скопировать напоминание» is longer than «Напомнить».
        wrapLabel
        loading={send.pending}
        disabled={send.message === null}
        onPress={send.send}
        testID="consent-send"
      />
      <ListRow
        title={dict.students.detail.tabAboutShort}
        chevron
        divider={false}
        inset={0}
        accessibilityLabel={format(m.calls.openSummaryOf, { name: row.name })}
        onPress={onSummary}
        style={styles.summary}
        testID="consent-open-summary"
      />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  footer: { gap: t.space.sm },
  // A row of a menu under a button: 44 to press, without the air of a list row.
  summary: { minHeight: t.sizes.minTouch, paddingVertical: 0 },
}));

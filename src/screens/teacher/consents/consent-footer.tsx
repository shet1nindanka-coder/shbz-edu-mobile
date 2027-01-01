import { View } from 'react-native';

import type { StudentConsentRow } from '@/api/types';
import { format, useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { ListRow } from '@/ui';

import { ConsentSend } from './consent-send';
import type { SendConsent } from './use-send-consent';
import { waitsForTeacher } from './words';

export type ConsentFooterProps = { row: StudentConsentRow; send: SendConsent; onSummary: () => void };

/**
 * Pinned under the message: the button — the main one while the next move is the teacher's — and the way to the student's card, where the rare
 * things are: turning the AI off for him, cancelling an answer. The parent has answered — nothing is to be sent, and the button went with the message
 * under «Отправить ссылку ещё раз» (`ConsentBody`): a second letter to one who had just said «no» was one press away (round 9).
 */
export function ConsentFooter({ row, send, onSummary }: ConsentFooterProps) {
  const styles = useStyles();
  const { dict, m } = useI18n();
  return (
    <View style={styles.footer}>
      {row.parent === 'answered' ? null : <ConsentSend send={send} main={waitsForTeacher(row.parent)} />}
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

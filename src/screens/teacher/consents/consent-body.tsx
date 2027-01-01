import { View } from 'react-native';

import { errorText } from '@/api';
import type { StudentConsentRow } from '@/api/types';
import { DisclosureRow } from '@/components/disclosure-row';
import { useI18n } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';
import { Card, Notice, SectionCaption, Skeleton, Text } from '@/ui';

import { ConsentSend } from './consent-send';
import { useConsentLine } from './use-consent-line';
import type { SendConsent } from './use-send-consent';

export type ConsentBodyProps = {
  row: StudentConsentRow;
  now: number;
  /** The message the parent gets (`message`; null — his link is not read yet) and, once he has answered, its button. */
  send: SendConsent;
  /** Why the link did not come. */
  failure: { error: unknown } | null;
  /** «Отправить ссылку ещё раз» was pressed: of a parent who has answered the message is asked for. */
  again: boolean;
  onAgain: () => void;
};

/**
 * What is said about one student of «Согласия родителей» (100 §6.4): his state as a whole, and the very message his parent gets — a legal text: whole, to
 * be read and selected. The teacher sees what he is about to send. The parent has answered — the window is about the answer, and the message with its
 * button stands under a fold, closed each time.
 */
export function ConsentBody({ row, now, send, failure, again, onAgain }: ConsentBodyProps) {
  const styles = useStyles();
  const theme = useTheme();
  const { dict, m } = useI18n();
  const t = dict.consent.teacher;
  const { message } = send;
  const answered = row.parent === 'answered';
  const line = useConsentLine()(row, now);
  return (
    <View style={styles.body}>
      <View style={styles.state}>
        {row.login ? (
          <Text variant="small" color="textMuted" testID="consent-panel-login">
            {row.login}
          </Text>
        ) : null}
        <Text variant="body" color="label" accessibilityLiveRegion="polite" testID="consent-panel-state">
          {line}
        </Text>
      </View>
      {answered ? <DisclosureRow label={m.teacher.consents.sendAgain} expanded={again} onToggle={onAgain} testID="consent-again" /> : null}
      {answered && !again ? null : failure ? (
        <Notice tone="error" text={errorText(failure.error, m.common.errors.generic)} testID="consent-panel-error" />
      ) : (
        <View style={styles.part}>
          {answered ? null : <SectionCaption style={styles.caption}>{t.messageTitle}</SectionCaption>}
          <Card padded={theme.space.md}>
            {message === null ? (
              <View accessible accessibilityLabel={m.common.a11y.loading} style={styles.reading}>
                <Skeleton index={0} />
                <Skeleton index={1} />
                <Skeleton index={2} width="60%" />
              </View>
            ) : (
              <Text variant="body" selectable testID="consent-panel-message">
                {message}
              </Text>
            )}
          </Card>
          {answered ? (
            <View style={styles.send}>
              <ConsentSend send={send} main={false} />
            </View>
          ) : null}
        </View>
      )}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  body: { gap: t.space.lg, paddingBottom: t.space.xs },
  state: { gap: t.space.xxxs },
  part: { gap: t.space.xs },
  // On the left edge of the state over it and the message under it.
  caption: { paddingHorizontal: 0 },
  reading: { gap: t.space.sm },
  send: { gap: t.space.sm, paddingTop: t.space.sm },
}));

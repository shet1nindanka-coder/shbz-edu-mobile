import { View } from 'react-native';

import { errorText } from '@/api';
import type { StudentConsentRow } from '@/api/types';
import { useI18n } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';
import { Card, Notice, SectionCaption, Skeleton, Text } from '@/ui';

import { consentLine } from './words';

export type ConsentBodyProps = {
  row: StudentConsentRow;
  now: number;
  /** The message the parent gets; null — his link is not read yet. */
  message: string | null;
  /** Why the link did not come. */
  failure: { error: unknown } | null;
};

/**
 * What is said about one student of «Согласия родителей» (100 §6.4): his state as a whole, and the very message his parent gets — a legal text: whole, to
 * be read and selected. The teacher sees what he is about to send.
 */
export function ConsentBody({ row, now, message, failure }: ConsentBodyProps) {
  const styles = useStyles();
  const theme = useTheme();
  const { dict, m, locale, zone } = useI18n();
  const t = dict.consent.teacher;
  return (
    <View style={styles.body}>
      <View style={styles.state}>
        {row.login ? (
          <Text variant="small" color="textMuted" testID="consent-panel-login">
            {row.login}
          </Text>
        ) : null}
        <Text variant="body" color="label" accessibilityLiveRegion="polite" testID="consent-panel-state">
          {consentLine(row, { texts: t, locale, zone, now })}
        </Text>
      </View>
      {failure ? (
        <Notice tone="error" text={errorText(failure.error, m.common.errors.generic)} testID="consent-panel-error" />
      ) : (
        <View style={styles.part}>
          <SectionCaption style={styles.caption}>{t.messageTitle}</SectionCaption>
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
}));

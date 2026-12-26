import { View, type StyleProp, type ViewStyle } from 'react-native';

import { makeStyles } from '@/theme';

import { Button } from './button';
import { Card } from './card';
import { Enter } from './enter';
import { Icon, type IconName } from './icon';
import { accessibilityLabelOf } from './a11y';
import { Text } from './text';
import { useAnnounce, useStatusAnnouncement } from './use-announce';

export type ErrorStateProps = {
  title: string;
  description?: string;
  /** Primary action, e.g. `dict.common.retry`. Shown only with `onRetry`. */
  retryLabel?: string;
  onRetry?: () => void;
  /** Disables the retry button and shows its spinner. */
  retrying?: boolean;
  /** Outline action, e.g. `dict.common.home`. Shown only with `onSecondary`. */
  secondaryLabel?: string;
  onSecondary?: () => void;
  /**
   * What came of the last «Попробовать снова» — a red line under the buttons («Нет связи с сервером…»). It
   * is spoken when it appears.
   */
  note?: string;
  /** The sign of the tile; default — the warning sign. */
  icon?: IconName;
  /** `neutral` — nothing is broken (there is no internet, and it comes back by itself): a grey sign, and the buttons do not call. */
  tone?: 'error' | 'neutral';
  /** Large muted numeral instead of the tile with the warning sign — `"404"` for the not-found shell. */
  numeral?: string;
  /** `card` — the site's centered surface card (default); `plain` — no card, for use inside a card. */
  variant?: 'card' | 'plain';
  /**
   * What VoiceOver speaks when the state appears (iOS). Default: title and description. Pass it when the
   * description changes on its own (a countdown), so the state is spoken once and not every second.
   */
  announcement?: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
};

/** Route error / not-found shell (`RouteErrorState`): tile, title, explanation, retry + home. */
export function ErrorState({
  title,
  description,
  retryLabel,
  onRetry,
  retrying = false,
  secondaryLabel,
  onSecondary,
  note,
  icon = 'alert',
  tone = 'error',
  numeral,
  variant = 'card',
  announcement,
  testID,
  style,
}: ErrorStateProps) {
  const styles = useStyles();
  const hasRetry = Boolean(retryLabel && onRetry);
  const hasSecondary = Boolean(secondaryLabel && onSecondary);
  // A screen that turns into its error shell after a failed load or refresh says so (iOS; `role="alert"`
  // covers the web, and Android reads the new content of the focused screen).
  useAnnounce(announcement ?? accessibilityLabelOf([title, description], '. '));
  // An event after the state appeared, so it is announced on Android too (a region mounted late stays silent).
  useStatusAnnouncement(note);
  const body = (
    <View style={styles.body} accessibilityRole="alert" testID={testID}>
      {numeral ? (
        <Text variant="metric" color="textMuted" tabular>
          {numeral}
        </Text>
      ) : (
        <View style={[styles.tile, tone === 'neutral' ? styles.tileNeutral : null]}>
          <Icon name={icon} size={24} color={tone === 'neutral' ? 'textMuted' : 'redText'} />
        </View>
      )}
      <Text variant="errorTitle" align="center">
        {title}
      </Text>
      {description ? (
        <Text variant="small" color="textMuted" align="center">
          {description}
        </Text>
      ) : null}
      {hasRetry || hasSecondary ? (
        <View style={styles.actions}>
          {hasRetry && retryLabel ? (
            <Button label={retryLabel} variant={tone === 'neutral' ? 'outline' : undefined} onPress={onRetry} loading={retrying} style={styles.actionButton} />
          ) : null}
          {hasSecondary && secondaryLabel ? (
            <Button label={secondaryLabel} variant="outline" onPress={onSecondary} style={styles.actionButton} />
          ) : null}
        </View>
      ) : null}
      {note ? (
        <Text variant="small" color="redText" align="center">
          {note}
        </Text>
      ) : null}
    </View>
  );
  if (variant === 'plain') return <View style={style}>{body}</View>;
  return (
    <Enter duration={180} offset={8} style={style}>
      <Card padded={24}>
        {body}
      </Card>
    </Enter>
  );
}

const useStyles = makeStyles((t) => ({
  body: { alignItems: 'center', gap: t.space.md },
  tile: {
    width: t.sizes.control.lg,
    height: t.sizes.control.lg,
    borderRadius: t.radii.md,
    backgroundColor: t.colors.redSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: t.space.xxs,
  },
  tileNeutral: { backgroundColor: t.colors.softBg },
  // In a card as wide as an iPad the buttons stay as wide as in a dialog.
  actions: {
    width: '100%',
    maxWidth: t.sizes.dialogMaxWidth,
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: t.space.md,
    marginTop: t.space.sm,
  },
  actionButton: { flexGrow: 1 },
}));

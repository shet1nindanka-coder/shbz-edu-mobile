import { useState } from 'react';
import { useWindowDimensions, View } from 'react-native';

import { useI18n, format } from '@/i18n';
import { formatInZone } from '@/domain/dates';
import { makeStyles, useTheme } from '@/theme';
import { hitSlopFor, Icon, PressableScale, Text, useTextScale } from '@/ui';

import { callButtonFit, type LessonCallButtonState } from './logic';

export type LessonCallButtonViewProps = {
  state: Exclude<LessonCallButtonState, { kind: 'none' }>;
  size: 'sm' | 'md';
  /** Next to «Доска» on a phone: how wide the row is, less what «Доска» takes, is known only after the first layout. */
  beside: boolean;
  onPress: () => void;
};

/** What «Доска» with its icon and the gap after it take at the two sizes, until the row has been measured. */
const BOARD_SHARE = { sm: 98, md: 116 } as const;

/**
 * «Видеозвонок» in the header of a lesson: always `outline`, so the one accent of the screen stays where it is
 * (96 R3), with the number of people inside as a plain counter — not the red one of unread things.
 */
export function LessonCallButton({ state, size, beside, onPress }: LessonCallButtonViewProps) {
  const theme = useTheme();
  const styles = useStyles();
  const window = useWindowDimensions();
  const { dict, locale, zone } = useI18n();
  const { scale } = useTextScale();
  const [measured, setMeasured] = useState<number | null>(null);
  const t = dict.call;

  const small = size === 'sm';
  const variant = small ? 'buttonSm' : 'button';
  const height = small ? theme.sizes.buttonSm : theme.sizes.button;
  const padding = small ? theme.space.md : theme.space.lg;
  const iconSize = small ? theme.sizes.icon.sm : theme.sizes.icon.md;
  const fontSize = theme.typography[variant].fontSize * scale;

  const soon = state.kind === 'soon';
  const time = soon ? (formatInZone(state.opensAt, 'time', locale, zone) ?? '') : '';
  const names = state.kind === 'open' ? state.names : [];
  // Not read yet: the place of the number is kept, or the label would move when it comes. «Вернуться в звонок» is long
  // enough without it, and whoever comes back does not ask who is there.
  const counter = state.kind === 'open' && !state.rejoin && (names === null || names.length > 0);
  const label = soon ? format(t.opensAt, { time }) : state.kind === 'live' ? t.inCall : state.rejoin ? t.rejoin : t.title;
  let spoken = label;
  if (soon) spoken = format(t.upcomingToday, { time });
  else if (state.kind === 'open' && state.blocked) spoken = `${label}. ${t.ended.removed}`;
  else if (state.kind === 'open' && names) spoken = `${label}. ${names.length > 0 ? format(t.inside, { names: names.join(', ') }) : t.empty}`;

  const width = measured ?? window.width - 2 * theme.space.lg - (beside ? BOARD_SHARE[size] : 0);
  const counterWidth = counter ? theme.sizes.icon.lg + theme.space.xs : 0;
  // A tablet gives the button its own width: everything fits.
  const { icon, labelScale } = theme.tablet
    ? { icon: true, labelScale: 1 }
    : callButtonFit({
        width,
        label,
        fontSize,
        chrome: 2 * (padding + theme.borders.interactive) + counterWidth,
        iconWidth: iconSize + theme.space.xs,
      });

  return (
    <PressableScale
      testID="lesson-call"
      accessibilityRole="button"
      accessibilityLabel={spoken}
      accessibilityHint={state.kind === 'live' ? t.expandCall : undefined}
      accessibilityState={{ disabled: soon }}
      disabled={soon}
      onPress={onPress}
      onLayout={theme.tablet ? undefined : (event) => setMeasured(event.nativeEvent.layout.width)}
      hitSlop={hitSlopFor(theme.sizes.minTouch, height)}
      style={[styles.button, { minHeight: height, paddingHorizontal: padding }, soon ? styles.soon : null]}
      pressedStyle={styles.pressed}
    >
      {state.kind === 'live' ? <View style={styles.dot} /> : icon ? <Icon name="video" size={iconSize} tint={theme.colors.textStrong} /> : null}
      <Text
        variant={variant}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.85}
        style={[styles.label, labelScale < 1 ? { fontSize: theme.typography[variant].fontSize * labelScale } : null]}
      >
        {label}
      </Text>
      {counter ? (
        <View style={[styles.counter, names ? null : styles.unread]}>
          {names ? (
            <Text variant="small" tabular numberOfLines={1} style={styles.count}>
              {String(names.length)}
            </Text>
          ) : null}
        </View>
      ) : null}
    </PressableScale>
  );
}

const useStyles = makeStyles((t) => ({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: t.space.xs,
    borderRadius: t.radii.md,
    borderWidth: t.borders.interactive,
    borderColor: t.colors.line2,
    backgroundColor: t.colors.cardBg,
  },
  pressed: { borderColor: t.colors.outlineHover },
  soon: { opacity: 0.5 },
  label: { flexShrink: 1, minWidth: 0, color: t.colors.textStrong },
  dot: { width: t.space.sm, height: t.space.sm, borderRadius: t.radii.full, backgroundColor: t.colors.accentSolid },
  counter: {
    minWidth: t.sizes.icon.lg,
    height: t.sizes.icon.lg,
    paddingHorizontal: t.space.xxs,
    borderRadius: t.radii.full,
    backgroundColor: t.colors.softBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unread: { opacity: 0 },
  count: { color: t.colors.textStrong },
}));

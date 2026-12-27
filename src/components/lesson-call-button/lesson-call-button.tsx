import { useEffect, useState } from 'react';
import { useWindowDimensions, View } from 'react-native';

import { useI18n, format } from '@/i18n';
import { formatInZone } from '@/domain/dates';
import { makeStyles, useTheme } from '@/theme';
import { hitSlopFor, Icon, PressableScale, Skeleton, Text, useTextScale } from '@/ui';

import { callButtonFit, callButtonGuest, callButtonRoom, callCounterWidth, type LessonCallButtonState } from './logic';

export type LessonCallButtonViewProps = {
  state: Exclude<LessonCallButtonState, { kind: 'none' }>;
  size: 'sm' | 'md';
  /** Next to «Доска» on a phone: how wide the row is, less what «Доска» takes, is known only after the first layout. */
  beside: boolean;
  /** Of the lesson of a student (`LessonCallButtonProps.leaderName`). */
  leaderName?: string;
  onPress: () => void;
};

/** So long the button waits for who is inside before it says «Видеозвонок» alone. */
const READ_WAIT_MS = 1_200;

/** What «Доска» with its icon and the gap after it take at the two sizes, until the row has been measured. */
const BOARD_SHARE = { sm: 98, md: 116 } as const;

/**
 * «Видеозвонок» in the header of a lesson: always `outline`, so the one accent of the screen stays where it is
 * (96 R3). Who is inside stands after it: the first name of the only one, for a student that of the teacher with the number of the rest, or
 * people and their number, muted — never a figure in a circle, that one is of unread things and was taken for a missed call.
 *
 * Its words come once it is known who is inside, a moment after its frame: the word stood off the middle with a hole beside it, and jumped to the
 * left as the name came (Кирилл, Софья, round 8).
 */
export function LessonCallButton({ state, size, beside, leaderName, onPress }: LessonCallButtonViewProps) {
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
  // «Вернуться в звонок» is long enough without it, and whoever comes back does not ask who is there.
  const asksWho = state.kind === 'open' && !state.rejoin;
  const counter = asksWho && names !== null && names.length > 0;
  const isUnread = asksWho && names === null;
  const [waited, setWaited] = useState(false);
  useEffect(() => {
    if (!isUnread) return;
    const timer = setTimeout(() => setWaited(true), READ_WAIT_MS);
    return () => clearTimeout(timer);
  }, [isUnread]);
  const label = soon ? format(t.opensAt, { time }) : state.kind === 'live' ? t.inCall : state.rejoin ? t.rejoin : t.title;
  let spoken = label;
  if (soon) spoken = format(t.upcomingToday, { time });
  else if (state.kind === 'open' && state.blocked) spoken = `${label}. ${t.ended.removed}`;
  else if (state.kind === 'open' && names) spoken = `${label}. ${names.length > 0 ? format(t.inside, { names: names.join(', ') }) : t.empty}`;

  const width = measured ?? window.width - 2 * theme.space.lg - (beside ? BOARD_SHARE[size] : 0);
  const sides = 2 * (padding + theme.borders.interactive);
  const counterWidth = counter ? callCounterWidth(names?.length ?? 1, theme.sizes.icon.sm, theme.space.xxs, theme.typography.small.fontSize * scale) + theme.space.xs : 0;
  const fit = { width: theme.tablet ? Infinity : width, fontSize, iconWidth: iconSize + theme.space.xs };
  const guest = counter ? callButtonGuest({ ...fit, names, waited: state.kind === 'open' && state.waited, label, chrome: sides }) : null;
  const shown = guest ? `${label} · ${guest}` : label;
  // A tablet gives the button its own width: everything fits.
  const { icon, labelScale } = callButtonFit({ ...fit, label: shown, chrome: sides + (guest ? 0 : counterWidth) });
  const room = theme.tablet && leaderName ? callButtonRoom({ label: t.title, leader: leaderName, fontSize, chrome: sides, iconWidth: fit.iconWidth }) : undefined;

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
      style={[styles.button, { minHeight: height, minWidth: room, paddingHorizontal: padding }, soon ? styles.soon : null]}
      pressedStyle={styles.pressed}
    >
      {isUnread && !waited ? (
        <View style={styles.reading}>
          <Skeleton width="60%" height={theme.space.md} />
        </View>
      ) : null}
      <View style={[styles.content, isUnread && !waited ? styles.unread : null]}>
        {state.kind === 'live' ? <View style={styles.dot} /> : icon ? <Icon name="video" size={iconSize} tint={theme.colors.textStrong} /> : null}
        <Text
          variant={variant}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.85}
          style={[styles.label, labelScale < 1 ? { fontSize: theme.typography[variant].fontSize * labelScale } : null]}
        >
          {shown}
        </Text>
        {counter && !guest ? (
          <View style={styles.counter}>
            <Icon name="users" size={theme.sizes.icon.sm} color="textMuted" />
            <Text variant="small" color="textMuted" tabular numberOfLines={1}>
              {String(names.length)}
            </Text>
          </View>
        ) : null}
      </View>
    </PressableScale>
  );
}

const useStyles = makeStyles((t) => ({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: t.radii.md,
    borderWidth: t.borders.interactive,
    borderColor: t.colors.line2,
    backgroundColor: t.colors.cardBg,
  },
  content: { flexShrink: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: t.space.xs },
  pressed: { borderColor: t.colors.outlineHover },
  soon: { opacity: 0.5 },
  label: { flexShrink: 1, minWidth: 0, color: t.colors.textStrong },
  dot: { width: t.space.sm, height: t.space.sm, borderRadius: t.radii.full, backgroundColor: t.colors.accentSolid },
  counter: { flexDirection: 'row', alignItems: 'center', gap: t.space.xxs },
  unread: { opacity: 0 },
  reading: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center' },
}));

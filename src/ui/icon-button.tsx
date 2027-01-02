import { StyleSheet, View, type GestureResponderEvent, type StyleProp, type ViewStyle } from 'react-native';

import { makeStyles, useTheme } from '@/theme';

import { CountBadge } from './count-badge';
import { Glass } from './glass';
import { Icon, type IconName } from './icon';
import { hitSlopFor, PressableScale } from './internal/pressable-scale';
import { Spinner } from './spinner';

export type IconButtonVariant = 'circle' | 'glass' | 'ghost' | 'danger' | 'dangerRaised';

export type IconButtonProps = {
  icon: IconName;
  /** Required: an icon button has no visible text. */
  accessibilityLabel: string;
  onPress?: (event: GestureResponderEvent) => void;
  /**
   * `circle` — the 44 outlined mark (`.st`: white, radius 12) for buttons inside content: close, arrows, the «⋯» of
   * a card or a panel;
   * `glass` — the 44 round glass button: every icon button of a screen header (search, bell, the «⋯» and the marks of
   * the page itself);
   * `ghost` — no outline; `danger` — 24px "×" remove; `dangerRaised` — the same over an image.
   */
  variant?: IconButtonVariant;
  /**
   * The button is a switch that is on: a `circle` gets an ink outline, a `glass` one is filled with ink, as an "on"
   * control of the whiteboard's and the call's glass is.
   */
  active?: boolean;
  disabled?: boolean;
  /**
   * The action behind the button is running: a spinner stands in place of the glyph and a press does
   * nothing. The button keeps its full colour — it is busy, not unavailable.
   */
  loading?: boolean;
  /** Unread counter in the top-right corner (hidden at 0, `9+` above 9). */
  badge?: number;
  /**
   * Whether `badge` is known (`CountBadge.armed`): the first piece of news jumps in, a start does not. Without it the badge is there from 1 on and every growth
   * jumps.
   */
  badgeArmed?: boolean;
  /** Glyph size override (default 20; 16 for danger). */
  iconSize?: number;
  /** Raw glyph colour, for a button that sits on a tinted surface (a notice). */
  tint?: string;
  /** The glyph is a filled shape (`Icon`): the star of a favourite. */
  filled?: boolean;
  accessibilityHint?: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
};

/** Icon-only button. The visual is 44 (24 for the remove cross); the touch target is always at least 44. */
export function IconButton({
  icon,
  accessibilityLabel,
  onPress,
  variant = 'circle',
  active = false,
  disabled = false,
  loading = false,
  badge,
  badgeArmed,
  iconSize,
  tint,
  filled = false,
  accessibilityHint,
  testID,
  style,
}: IconButtonProps) {
  const theme = useTheme();
  const styles = useStyles();
  const c = theme.colors;
  const small = variant === 'danger' || variant === 'dangerRaised';
  const inactive = disabled || loading;
  const diameter = small ? theme.sizes.dangerIcon : theme.sizes.iconCircle;
  // A caller may shrink the visual through `style` (the 28pt close button of a notice): the touch target
  // must be grown from the size actually rendered, not from the default diameter.
  const override = StyleSheet.flatten(style);
  const width = typeof override?.width === 'number' ? override.width : diameter;
  const height = typeof override?.height === 'number' ? override.height : diameter;

  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: inactive, selected: active, busy: loading }}
      disabled={inactive}
      onPress={onPress}
      hitSlop={hitSlopFor(width, height)}
      // Glass answers a press itself: it grows under the finger and springs back (Glisse's touch feel).
      scaleTo={variant === 'glass' ? 1 : undefined}
      testID={testID}
      style={[
        styles.base,
        { width: diameter, height: diameter },
        variant === 'circle' ? (active ? styles.circleActive : styles.circle) : null,
        variant === 'glass' ? styles.glass : null,
        variant === 'dangerRaised' ? [styles.raised, theme.shadows.raisedIcon] : null,
        disabled ? { opacity: variant === 'danger' ? 0.3 : 0.4 } : null,
        style,
      ]}
      pressedStyle={
        small
          ? { backgroundColor: c.redSoft, borderColor: c.dangerOutline }
          : variant === 'circle'
            ? { borderColor: c.outlineHover }
            : variant === 'glass'
              ? null
              : { backgroundColor: c.tabHover }
      }
    >
      {({ pressed }) => {
        const glyphSize = iconSize ?? (small ? theme.sizes.icon.sm : theme.sizes.icon.md);
        const ink =
          tint ??
          (variant === 'danger'
            ? c.dangerText
            : variant === 'dangerRaised'
              ? pressed
                ? c.dangerText
                : c.textMuted
              : variant === 'circle' && !active
                ? c.textMuted
                : variant === 'glass'
                  ? active
                    ? c.tabActiveText
                    : c.label
                  : c.textStrong);
        const glyph = (
          <View style={variant === 'danger' && !pressed ? styles.dimmed : null}>
            {loading ? <Spinner size={glyphSize} tint={ink} /> : <Icon name={icon} size={glyphSize} tint={ink} filled={filled} />}
          </View>
        );
        return (
          <>
            {variant === 'glass' ? (
              // The icon lies on the glass and grows with it when the glass answers the finger.
              <Glass interactive style={styles.glassFill} contentStyle={[styles.glassContent, active ? styles.glassActive : null]}>
                {glyph}
              </Glass>
            ) : (
              glyph
            )}
            {badge || (badge === 0 && badgeArmed) ? <CountBadge count={badge} armed={badgeArmed} style={styles.badge} /> : null}
          </>
        );
      }}
    </PressableScale>
  );
}

const useStyles = makeStyles((t) => ({
  base: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: t.radii.full,
    borderWidth: t.borders.interactive,
    borderColor: 'transparent',
  },
  circle: { borderRadius: t.radii.md, backgroundColor: t.colors.cardBg, borderColor: t.colors.line2 },
  circleActive: { borderRadius: t.radii.md, backgroundColor: t.colors.soft2, borderColor: t.colors.textStrong },
  glass: { borderWidth: 0 },
  glassFill: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
  glassContent: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  // The content box is not clipped by the glass everywhere: it brings the round corners itself.
  glassActive: { borderRadius: t.radii.full, backgroundColor: t.colors.tabActiveBg },
  raised: { backgroundColor: t.colors.cardBg, borderColor: t.colors.line2 },
  // The remove glyph is quiet until touched (opacity 0.55 → 1 on the site).
  dimmed: { opacity: 0.55 },
  badge: { position: 'absolute', top: -t.space.xxs, right: -t.space.xxs },
}));

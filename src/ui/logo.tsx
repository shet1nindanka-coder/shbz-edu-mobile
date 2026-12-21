import { type StyleProp, type TextStyle } from 'react-native';

import { useI18n } from '@/i18n';
import { useTheme } from '@/theme';

import { Text } from './text';

export type LogoProps = {
  /** Font size of the lockup: 24 in the top bar (default), 26 on login. */
  size?: number;
  /** `default` — ink + brand; `onDark` — forces white ink; `mono` — one inherited colour. */
  variant?: 'default' | 'onDark' | 'mono';
  /** Colour of the `mono` variant; default is the strong text colour. */
  monoColor?: string;
  /** Accessible name; default `dict.brand.name` («ШБЗ Школа» / "ShBZ School"). */
  accessibilityLabel?: string;
  style?: StyleProp<TextStyle>;
};

/**
 * Logo «ШБЗШкола» / "ShBZSchool" in Onest Black: `dict.brand.short` in ink, `dict.brand.sub` in the muted
 * text colour (docs/spec/93-sync-shell.md §2.7, owner 09.12.2026: the brand follows the language). The
 * lockup is live text, as on the site: two parts of one word with no space, told apart by colour only.
 */
export function Logo({ size = 24, variant = 'default', monoColor, accessibilityLabel, style }: LogoProps) {
  const theme = useTheme();
  const { brand: names } = useI18n().dict;
  const mono = variant === 'mono' ? (monoColor ?? theme.colors.textStrong) : null;
  const ink = mono ?? (variant === 'onDark' ? theme.colors.onAccent : theme.colors.logoInk);
  // One accent in the design (the mint gradient, for actions): the suffix is a quiet grey, not a green of its own.
  const brand = mono ?? theme.colors.textMuted;
  const lineHeight = Math.round(size * 1.2);
  return (
    <Text
      accessible
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel ?? names.name}
      numberOfLines={1}
      maxFontSizeMultiplier={1}
      style={[
        {
          fontFamily: theme.fonts.black,
          fontSize: size,
          lineHeight,
          letterSpacing: -0.015 * size,
          color: ink,
        },
        style,
      ]}
    >
      {names.short}
      {/* The nested span repeats the lockup's line height: the app Text would otherwise bring the body
          variant's 22pt, and on Android every span's line height shrinks the shared line box. */}
      <Text maxFontSizeMultiplier={1} style={{ fontFamily: theme.fonts.black, fontSize: size, lineHeight, color: brand }}>
        {names.sub}
      </Text>
    </Text>
  );
}

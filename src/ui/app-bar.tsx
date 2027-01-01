import type { ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';

import { accessibilityLabelOf } from './a11y';
import { ScreenHeader } from './screen-header';

export type AppBarProps = {
  /** Screen title. Ignored when `left` is given. */
  title?: string;
  /** Small line under the title. */
  subtitle?: string;
  /** The longest subtitle of the pages the title switches between: its height is kept on each of them (`ScreenHeader`). */
  subtitleRoom?: string;
  /** What a screen reader hears in place of `subtitle`, when the eye has the rest from elsewhere. */
  subtitleSpoken?: string;
  /** Replaces the title block. */
  left?: ReactNode;
  /** Trailing controls: round glass buttons (search, bell, avatar). */
  right?: ReactNode;
  /** Shows the "back" link above the title; needs `backLabel` (what a screen reader says). */
  onBack?: () => void;
  backLabel?: string;
  /** Visible text of the back link («Домашние задания»); default: `backLabel`. */
  backTitle?: string;
  /** Screen controls of the header (segments, the main button): in the header row on a tablet, under it on a phone. */
  aside?: ReactNode;
  /** The least window of a tablet that has room for `aside` beside the title; in a narrower one it stands under it (`ScreenHeader`). */
  asideMinWindow?: number;
  /** Phone: the title (`left`) takes a row of its own under the round buttons — a section's page switch. */
  titleOwnRow?: boolean;
  /** Kept for the callers of the previous design: the header has no bar and no hairline any more. */
  border?: boolean;
  /** Pad the status-bar inset; default on. Switch off inside a modal sheet. */
  safeTop?: boolean;
  testID?: string;
  style?: StyleProp<ViewStyle>;
};

/**
 * The screen header under its previous name: the title on the left (with the "back" link above it), the
 * round buttons on the right. See `ScreenHeader`.
 */
export function AppBar({ title, subtitle, subtitleRoom, subtitleSpoken, left, right, onBack, backLabel, backTitle, aside, asideMinWindow, titleOwnRow, safeTop = true, testID, style }: AppBarProps) {
  return (
    <ScreenHeader
      testID={testID}
      title={title}
      titleNode={left}
      subtitle={subtitle}
      subtitleRoom={subtitleRoom}
      subtitleSpoken={subtitleSpoken}
      back={
        onBack && backLabel
          ? {
              label: backTitle ?? backLabel,
              onPress: onBack,
              // The spoken name starts with the visible text («Темы, вернуться назад»), so voice control
              // finds the link by what the eye reads on it.
              accessibilityLabel: backTitle && backTitle !== backLabel ? accessibilityLabelOf([backTitle, backLabel]) : backLabel,
            }
          : undefined
      }
      actions={right}
      aside={aside}
      asideMinWindow={asideMinWindow}
      titleOwnRow={titleOwnRow}
      safeTop={safeTop}
      style={style}
    />
  );
}

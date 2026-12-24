import type { ReactNode } from 'react';
import { useWindowDimensions } from 'react-native';

import { useI18n } from '@/i18n';
import { useAppNavigation } from '@/navigation';
import { useTheme } from '@/theme';
import { AppBar, Logo, PressableScale, widthForText } from '@/ui';

import { ShellActions } from './ShellActions';

/** The width of a letter of `pageTitle` (24 / 700), on the generous side: «Расписание» is 138 pt. */
const TITLE_LETTER_WIDTH = 14.5;

export type ShellAppBarProps = {
  /** Screen title: the section name («Домашние задания»), or the greeting on the overview. Without it the logo is shown. */
  title?: string;
  /** One muted line under the title. */
  subtitle?: string;
  /** The longest subtitle of the pages `titleNode` switches between: its height is kept on each of them. */
  subtitleRoom?: string;
  /**
   * Replaces the title text: the page switch of a section (`SectionTitleSwitch`). On a phone it takes a
   * row of its own under the round buttons.
   */
  titleNode?: ReactNode;
  /**
   * Controls of the section that belong to its header — a segmented switch, the main button: in the header
   * row on a tablet, in a row of their own under it on a phone.
   */
  aside?: ReactNode;
  testID?: string;
};

/**
 * Header of every section root (docs/design/glass-over-paper.md §5): the title on the left and the three
 * round glass buttons on the right — number search, the bell with its unread counter, the avatar that
 * leads to the profile.
 *
 * Usage: `<Screen header={<ShellAppBar title={m.shell.tabs.homeworks} />}>`.
 */
export function ShellAppBar({ title, subtitle, subtitleRoom, titleNode, aside, testID }: ShellAppBarProps) {
  const { dict } = useI18n();
  const navigation = useAppNavigation();
  const theme = useTheme();
  const window = useWindowDimensions();
  // Beside three buttons a phone of 320 pt (the display zoom), or one of 360 pt with a large OS font, has less room than
  // «Расписание» takes in one piece: the word was torn. The title then takes the row under the buttons, like a page switch.
  const beside = window.width - 2 * theme.space.gutter - 3 * theme.sizes.minTouch - 2 * theme.space.sm - theme.space.md;
  const longestWord = Math.max(0, ...(title ?? '').split(' ').map((word) => word.length));
  const tooNarrow = !theme.tablet && widthForText(longestWord * TITLE_LETTER_WIDTH, window.fontScale) > beside;
  return (
    <AppBar
      testID={testID ?? 'shell-app-bar'}
      title={title}
      subtitle={subtitle}
      subtitleRoom={subtitleRoom}
      left={
        titleNode ??
        (title === undefined ? (
          <PressableScale accessibilityRole="button" accessibilityLabel={dict.common.home} onPress={navigation.goHome} scaleTo={1} hitSlop={10}>
            <Logo size={24} />
          </PressableScale>
        ) : undefined)
      }
      aside={aside}
      // The page switch of a section needs the whole width of a phone: beside the three round buttons its
      // titles stacked into a column («Дев-панель / Журнал / Статистика»).
      titleOwnRow={(titleNode !== undefined && titleNode !== null) || tooNarrow}
      right={<ShellActions />}
    />
  );
}

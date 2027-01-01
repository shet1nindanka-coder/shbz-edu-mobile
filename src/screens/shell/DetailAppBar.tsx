import type { ReactNode } from 'react';

import { useI18n } from '@/i18n';
import { useAppNavigation } from '@/navigation';
import { useOpenRole } from '@/providers';
import { useTheme } from '@/theme';
import { AppBar } from '@/ui';

import { ShellActions } from './ShellActions';

export type DetailAppBarProps = {
  title?: string;
  /** Replaces the title text, under the "back" link: a title that switches pages (`HeadingSwitch`, «ЕГЭ · ОГЭ»). */
  titleNode?: ReactNode;
  subtitle?: string;
  /** The longest subtitle of the pages `titleNode` switches between: its height is kept on each of them. */
  subtitleRoom?: string;
  /** What a screen reader hears in place of `subtitle`, when the eye has the rest from elsewhere. */
  subtitleSpoken?: string;
  /**
   * Where "back" leads, shown in the link above the title: «‹ Домашние задания». Default: the generic
   * «Назад». A screen reader always hears «Вернуться назад».
   */
  backTitle?: string;
  /** Compact controls next to the title: a «⋯» menu, a "+" mark. */
  right?: ReactNode;
  /**
   * Larger controls of the screen that belong to its header (a segmented switch, the main button): in the
   * header row on a tablet, in a row of their own under the title on a phone.
   */
  aside?: ReactNode;
  /**
   * For a wide `aside` (the four tabs of a student's card): the least window of a tablet, at the default text size, where
   * it stands beside the title. In a narrower one it takes a row of its own under it.
   */
  asideMinWindow?: number;
  /** Custom back action; default: go back, or to the role home when there is no history. */
  onBack?: () => void;
  testID?: string;
};

/**
 * Header of a pushed screen (docs/design/glass-over-paper.md §5): the "back" link above the title. "Back"
 * always works — after a web reload or a deep entry there is no history, so it leads to the role's home
 * instead of doing nothing.
 *
 * A phone shows only the link, the title and the screen's own controls: a pushed screen is about one
 * thing, and the title needs the whole width. A tablet has the room, so the three round buttons stay.
 *
 * Usage: `<Screen header={<DetailAppBar title={topic.title} backTitle={m.shell.tabs.topics} />}>`.
 */
export function DetailAppBar({ title, titleNode, subtitle, subtitleRoom, subtitleSpoken, backTitle, right, aside, asideMinWindow, onBack, testID }: DetailAppBarProps) {
  const { m } = useI18n();
  const theme = useTheme();
  const navigation = useAppNavigation();
  // The round buttons belong to an open role: «Демо-данные» and the legal documents are also opened from the sign-in and from the rules of the
  // platform, where the bell and the search are closed.
  const signedIn = useOpenRole() !== null;
  const link = backTitle ?? m.common.back;
  return (
    <AppBar
      testID={testID ?? 'detail-app-bar'}
      title={title}
      left={titleNode}
      subtitle={subtitle}
      subtitleRoom={subtitleRoom}
      subtitleSpoken={subtitleSpoken}
      aside={aside}
      asideMinWindow={asideMinWindow}
      right={
        theme.tablet && signedIn ? (
          <>
            {right}
            <ShellActions />
          </>
        ) : (
          right
        )
      }
      onBack={onBack ?? navigation.back}
      // «Темы, вернуться назад»; a plain «Назад» says it already.
      backLabel={link === m.common.back ? link : m.common.a11y.goBack}
      backTitle={link}
    />
  );
}

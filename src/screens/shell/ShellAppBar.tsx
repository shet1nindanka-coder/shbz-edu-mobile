import type { ReactNode } from 'react';

import { useI18n } from '@/i18n';
import { useAppNavigation } from '@/navigation';
import { AppBar, Logo, PressableScale } from '@/ui';

import { ShellActions } from './ShellActions';

export type ShellAppBarProps = {
  /** Screen title: the section name («Домашние задания»), or the greeting on the overview. Without it the logo is shown. */
  title?: string;
  /** One muted line under the title. */
  subtitle?: string;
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
export function ShellAppBar({ title, subtitle, titleNode, aside, testID }: ShellAppBarProps) {
  const { dict } = useI18n();
  const navigation = useAppNavigation();
  return (
    <AppBar
      testID={testID ?? 'shell-app-bar'}
      title={title}
      subtitle={subtitle}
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
      titleOwnRow={titleNode !== undefined && titleNode !== null}
      right={<ShellActions />}
    />
  );
}

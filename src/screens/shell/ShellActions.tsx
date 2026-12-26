import { plural, useI18n } from '@/i18n';
import { useAppNavigation, useCurrentTab, useScreenFocused } from '@/navigation';
import { useCurrentUser } from '@/providers';
import { useTheme } from '@/theme';
import { Avatar, IconButton, PressableScale, navIcons } from '@/ui';

import { useNotifications, useReadLessonNews } from './use-shell-data';

/** The route of the student's «Занятие». */
const LESSON_TAB = 'lesson';

/**
 * The three round buttons of a screen header (docs/design/glass-over-paper.md §5): number search, the bell
 * with its unread counter, and the avatar that leads to the profile and settings. Search opens the panel
 * at the top of the screen. The bell of «Занятие» does not call the student to the lesson he is at (`useReadLessonNews`).
 */
export function ShellActions() {
  const theme = useTheme();
  const { locale, dict, m } = useI18n();
  const navigation = useAppNavigation();
  const user = useCurrentUser();
  const notifications = useNotifications();
  const tab = useCurrentTab();
  // Every tab has its own bell, and they all stay mounted.
  useReadLessonNews(useScreenFocused() && user.role === 'STUDENT' && tab === LESSON_TAB);
  const unread = notifications.data?.unreadCount ?? 0;
  const t = dict.student.notifications;

  return (
    <>
      <IconButton
        icon={navIcons.search}
        variant="glass"
        accessibilityLabel={dict.numberSearch.open}
        onPress={navigation.openNumberSearch}
        testID="app-bar-search"
      />
      <IconButton
        icon={navIcons.notifications}
        variant="glass"
        accessibilityLabel={unread > 0 ? plural(locale, unread, t.ariaUnreadForms) : t.aria}
        badge={unread}
        onPress={navigation.openNotifications}
        testID="app-bar-bell"
      />
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={m.shell.nav.profile}
        onPress={navigation.openSettings}
        testID="app-bar-settings"
        style={{ borderRadius: theme.radii.full }}
      >
        <Avatar name={user.name} />
      </PressableScale>
    </>
  );
}

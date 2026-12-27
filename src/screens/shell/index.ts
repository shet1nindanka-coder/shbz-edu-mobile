// Shell: the screens the shell owns and the chrome every area reuses.
//
// For area screens:
//   <Screen header={<ShellAppBar title={m.shell.tabs.homeworks} />}>                section roots
//   <Screen header={<DetailAppBar title={…} backTitle={m.shell.tabs.homeworks} />}>  pushed screens
//   <NotFoundScreen />                       a detail whose entity is gone (404)
//   <ShellAppBar titleNode={<SectionTitleSwitch active="calls.list" />} />   «Ученики · Звонки», «Аккаунты · Звонки»,
//                                            «Занятия · Черновики ДЗ», «Дев-панель · Журнал · Статистика»
//   <DetailAppBar titleNode={<HeadingSwitch … />} />   a title that switches pages which are no section («ЕГЭ · ОГЭ»)
//   <SyncPlaceholderScreen screen="planner.schedule" />   a section not built yet (SYNC-TODO)
//   useBackTitle()                           `backTitle` of a pushed screen that is opened from several places
//   <ShellActions />, useStudentStreak(), useNotifications()
//   <NumberSearchButton />                   the search in the `right` of a pushed page of one number; a phone only
//   useHomeworkNews(), useHomeworkChange(id), useReadHomeworkNews(id, looking)   the bell for the pages of a homework: «новое»
//                                            and «изменено» of the rows, what has been changed, its rows read (they ask nothing)
//   <TeacherContact variant="button" />      the school's contact, copied by a press: where a student has nobody else to ask
//   useReminders()                           the local reminders and their permission: a switch of them outside the profile
//   (the countdown helpers moved to `@/components/retry-wait`)
//   export { RouteErrorBoundary as ErrorBoundary }   already done by every route file
export { DemoDataScreen } from './DemoDataScreen';
export { DetailAppBar, type DetailAppBarProps } from './DetailAppBar';
export { FileViewerScreen, type FileViewerScreenProps } from './FileViewerScreen';
export { HeadingSwitch, type HeadingSwitchProps } from './HeadingSwitch';
export { LaunchScreen } from './LaunchScreen';
export { LockGate } from './LockGate';
export { LoginScreen } from './LoginScreen';
export { ModalRouteFrame, type ModalRouteFrameProps } from './ModalRouteFrame';
export { NotFoundScreen, type NotFoundScreenProps } from './NotFoundScreen';
export { NotificationsScreen } from './NotificationsScreen';
export { NumberSearchButton } from './NumberSearchButton';
export { NumberSearchScreen } from './NumberSearchScreen';
export { ReminderOpener } from './ReminderOpener';
export { SectionTitleSwitch, type SectionTitleSwitchProps } from './SectionSwitch';
export { SyncPlaceholderScreen, type SyncPlaceholderScreenProps } from './SyncPlaceholderScreen';
export { RouteErrorBoundary } from './RouteErrorBoundary';
export { SettingsScreen } from './SettingsScreen';
export { ShellAppBar, type ShellAppBarProps } from './ShellAppBar';
export { ShellActions } from './ShellActions';
export { TeacherContact, type TeacherContactProps } from './teacher-contact';
export { TermsScreen } from './TermsScreen';
export { screenTitle } from './screen-titles';
export { useBackTitle } from './use-back-title';
export { useReminders, type Reminders } from './use-reminders';
export type { HomeworkChange, HomeworkNews } from './notification-row';
export { useHomeworkChange, useHomeworkNews, useNotifications, useReadHomeworkNews, useStreakToday, useStudentStreak } from './use-shell-data';

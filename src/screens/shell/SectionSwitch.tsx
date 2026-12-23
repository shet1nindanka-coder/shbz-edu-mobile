import type { ScreenId } from '@/api/types';
import { useI18n } from '@/i18n';
import { useAppNavigation, type AppLink } from '@/navigation';
import { sectionOfSegment, sectionSegments } from '@/navigation/registry';
import { useCurrentUser } from '@/providers/session-provider';

import { HeadingSwitch } from './HeadingSwitch';
import { screenTitle } from './screen-titles';

/** The pages of the section `active` belongs to for the viewer's role (the page alone outside a section). */
function useSectionPages(active: ScreenId): readonly ScreenId[] {
  const user = useCurrentUser();
  const section = sectionOfSegment(user.role, active);
  return section ? sectionSegments(user.role, section) : [active];
}

export type SectionTitleSwitchProps = {
  /** The page on screen: `teacher.students`, `planner.drafts`, `calls.list`, … */
  active: ScreenId;
};

/**
 * The header title that switches the pages of one section (the site's `components/students-section-header.tsx`,
 * owner decision 02.12.2026): «Ученики · Звонки» and «Занятия · Черновики ДЗ» for a teacher, «Аккаунты · Звонки» and
 * «Дев-панель · Журнал · Статистика» for the developer. Switching REPLACES the page (a `tabSegment`), so "back" never walks
 * between them. No segmented control under the title — the owner found it alien to these pages. The look is `HeadingSwitch`.
 *
 * Usage: `<ShellAppBar titleNode={<SectionTitleSwitch active="calls.list" />} />`.
 */
export function SectionTitleSwitch({ active }: SectionTitleSwitchProps) {
  const { m } = useI18n();
  const navigation = useAppNavigation();
  const pages = useSectionPages(active).map((page) => ({ key: page, title: screenTitle(page, m.shell.tabs) }));
  return <HeadingSwitch pages={pages} active={active} onSelect={(page) => navigation.replace({ screen: page } as AppLink)} testID="section-title-switch" />;
}

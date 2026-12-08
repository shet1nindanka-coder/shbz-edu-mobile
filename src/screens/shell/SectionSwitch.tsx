import { View } from 'react-native';

import type { ScreenId } from '@/api/types';
import { useI18n } from '@/i18n';
import { useAppNavigation, type AppLink } from '@/navigation';
import { sectionOfSegment, sectionSegments } from '@/navigation/registry';
import { useCurrentUser } from '@/providers/session-provider';
import { makeStyles, useTheme } from '@/theme';
import { PressableScale, Segmented, Text } from '@/ui';

import { screenTitle } from './screen-titles';

/** The pages of the section `active` belongs to for the viewer's role (the page alone outside a section). */
function useSectionPages(active: ScreenId): readonly ScreenId[] {
  const user = useCurrentUser();
  const section = sectionOfSegment(user.role, active);
  return section ? sectionSegments(user.role, section) : [active];
}

export type SectionTitleSwitchProps = {
  /** The page on screen: `teacher.students`, `developer.accounts` or `calls.list`. */
  active: ScreenId;
};

/**
 * The header title that switches the pages of one section (the site's `components/students-section-header.tsx`,
 * owner decision 02.12.2026, references Airbnb and Spotify): the title of the open page, and next to it the
 * title of the sibling page in the same type, muted, which opens it. «Ученики · Звонки» for a teacher,
 * «Аккаунты · Звонки» for the developer. Switching REPLACES the page (a `tabSegment`), so "back" never walks
 * between them. No segmented control under the title — the owner found it alien to this page.
 *
 * Usage: `<ShellAppBar titleNode={<SectionTitleSwitch active="calls.list" />} />`.
 */
export function SectionTitleSwitch({ active }: SectionTitleSwitchProps) {
  const styles = useStyles();
  const { m } = useI18n();
  const navigation = useAppNavigation();
  const pages = useSectionPages(active);
  return (
    <View style={styles.row} testID="section-title-switch">
      {pages.map((page) =>
        page === active ? (
          <Text key={page} variant="pageTitle" accessibilityRole="header" numberOfLines={1} style={styles.title}>
            {screenTitle(page, m.shell.tabs)}
          </Text>
        ) : (
          <PressableScale
            key={page}
            accessibilityRole="link"
            accessibilityLabel={screenTitle(page, m.shell.tabs)}
            onPress={() => navigation.replace({ screen: page } as AppLink)}
            scaleTo={1}
            hitSlop={8}
            pressedStyle={styles.pressed}
            testID={`section-title-switch-${page}`}
          >
            <Text variant="pageTitle" color="textMuted" numberOfLines={1} style={styles.title}>
              {screenTitle(page, m.shell.tabs)}
            </Text>
          </PressableScale>
        ),
      )}
    </View>
  );
}

export type SectionSegmentsProps = {
  /** The page on screen: `developer.panel`, `developer.journal` or `stats.main`. */
  active: ScreenId;
};

/**
 * Segmented switch between the pages of one section, for the developer panel: «Панель · Журнал ·
 * Статистика» (statistics and the journal live inside the panel — owner decision). Put it into the header
 * `aside`; switching replaces the page. The planner keeps its own `PlannerSegments`.
 */
export function SectionSegments({ active }: SectionSegmentsProps) {
  const { m } = useI18n();
  const theme = useTheme();
  const navigation = useAppNavigation();
  const pages = useSectionPages(active);
  return (
    <Segmented
      fill={!theme.tablet}
      role="tab"
      accessibilityLabel={screenTitle(pages[0] ?? active, m.shell.tabs)}
      options={pages.map((page) => ({ value: page, label: screenTitle(page, m.shell.tabs) }))}
      value={active}
      onChange={(next) => {
        if (next !== active) navigation.replace({ screen: next } as AppLink);
      }}
      testID="section-segments"
    />
  );
}

const useStyles = makeStyles((t) => ({
  row: { flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', columnGap: t.space.md },
  title: { flexShrink: 1 },
  pressed: { opacity: 0.6 },
}));

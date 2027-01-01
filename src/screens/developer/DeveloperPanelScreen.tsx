import { useQuery } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { View, useWindowDimensions, type ScrollViewInstance } from 'react-native';

import { errorText, qk, useApi } from '@/api';
import type { DeveloperPanelTab } from '@/api/types';
import { LoadFailure, isLoadFailed, refreshFailureOf } from '@/components/load-failure';
import { RetryWaitLine } from '@/components/retry-wait';
import { developerPanelTabs } from '@/domain/developer-panel-tabs';
import { format, useI18n } from '@/i18n';
import { useAppNavigation, useRefetchOnFocus, useScreenFocused, type ScreenParams } from '@/navigation';
import { SectionTitleSwitch, ShellAppBar, screenTitle } from '@/screens/shell';
import { usePullRefresh } from '@/services/query';
import { makeStyles, useTheme } from '@/theme';
import { LoadingState, Notice, Screen, Segmented } from '@/ui';

import { ActionsTab } from './panel/actions-tab';
import { BroadcastTab } from './panel/broadcast-tab';
import { budgetRows } from './panel/logic';
import { PhotoRetentionDialog } from './panel/photo-retention-dialog';
import { AI_FAILURES_QUERY } from './panel/server-monitor-logic';
import { SettingsSaveActions, SettingsSaveBar, SettingsStatusLine, useSettingsStatusShown } from './panel/settings-save';
import { SettingsTab } from './panel/settings-tab';
import { StatusTab } from './panel/status-tab';
import { useSettingsForm } from './panel/use-settings-form';

/** Route params of `developer.panel` (docs/spec/00-unified-contract.md §3; `ScreenParams` in src/navigation/routes.ts). */
export type DeveloperPanelScreenProps = ScreenParams['developer.panel'];

/** From this window width the save button fits the header row next to the three page titles. */
const ROOMY_HEADER_FROM = 1024;

/**
 * `developer.panel` (docs/spec/07-developer-content.md §1.9; layout: docs/design/glass-over-paper.md §7,
 * mockup D-panel; 91-sync-developer C4–C6, 93-sync-developer C2): the developer's service panel — status (with
 * the server monitor first), service actions, broadcast and site settings. The header title switches the pages
 * of the section «Дев-панель · Журнал · Статистика» (`SectionTitleSwitch`, as «Ученики · Звонки»), so the
 * panel's own tabs are the page's one segmented row (the site's one `.shbz-seg`; a second row of tabs is not
 * drawn); there are no status chips under it (the site dropped them). A tablet lays every tab out as two panels down
 * to the dock and keeps «Сохранить» in the header (on a narrow tablet — at the right end of the row of tabs, so the
 * panels stand at one place on every tab); on a phone the header scrolls away with the long form, so the save bar is pinned above the dock.
 *
 * The panel and the server monitor have neither a realtime event nor polling (07 §5): they are read on entry,
 * on every return to the screen, on pull-to-refresh and after each action. `tab` (a notification target, a web address) picks the
 * inner tab on arrival. A tab chosen by hand is written back to the route, so the route always names the
 * tab on screen and a later arrival at any tab — also the one of the previous arrival — shows that tab
 * (00 §3.3). Writing the param does not remount the screen: the forms keep what was typed.
 */
export function DeveloperPanelScreen({ tab }: DeveloperPanelScreenProps) {
  const styles = useStyles();
  const theme = useTheme();
  const window = useWindowDimensions();
  const api = useApi();
  const navigation = useAppNavigation();
  const focused = useScreenFocused();
  const { dict, m } = useI18n();
  const t = dict.planner.devPanel;
  const scrollRef = useRef<ScrollViewInstance>(null);

  const routeTab: DeveloperPanelTab = tab ?? 'status';
  // The local copy answers a tap at once; the route follows (see `selectTab`) and wins when it changes.
  const [active, setActive] = useState<DeveloperPanelTab>(routeTab);
  const [seenRouteTab, setSeenRouteTab] = useState(routeTab);
  if (seenRouteTab !== routeTab) {
    setSeenRouteTab(routeTab);
    setActive(routeTab);
  }

  const panel = useQuery({
    queryKey: qk('developer', 'getPanel'),
    queryFn: () => api.developer.getPanel(),
  });
  // «Сервер» of the status tab: its own read, refreshed with the panel (no polling — the site has none).
  const monitor = useQuery({
    queryKey: qk('developer', 'getServerMonitor'),
    queryFn: () => api.developer.getServerMonitor(),
  });
  // Whether the AI works: what it has broken down on since yesterday, from the journal. Read again after every action, as the rest.
  const aiFailures = useQuery({
    queryKey: qk('developer', 'getJournal', AI_FAILURES_QUERY),
    queryFn: () => api.developer.getJournal(AI_FAILURES_QUERY),
  });
  const data = panel.data;
  const refreshFailure = refreshFailureOf(panel);
  useRefetchOnFocus([panel, monitor, aiFailures], { always: true });
  const form = useSettingsForm(data?.settings);

  const { refreshing, refresh } = usePullRefresh([panel, monitor, aiFailures]);

  const selectTab = (next: DeveloperPanelTab) => {
    setActive(next);
    // Same screen, new `tab` param: the panel is already the focused tab root, so this only updates the
    // route. Without it a second notification for the route's old tab would change nothing.
    if (next !== routeTab) navigation.open({ screen: 'developer.panel', tab: next });
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  };

  const settingsShown = data !== undefined && form !== null && active === 'settings';
  const roomyHeader = window.width >= ROOMY_HEADER_FROM;
  // Without words the tablet's status row would only add an empty gap above the panels.
  const statusShown = useSettingsStatusShown(form);
  const statusRowShown = statusShown || (form?.waitSeconds ?? 0) > 0;
  const budgets = budgetRows(data?.aiBudgets);
  // A budget that is running out is the one warning of the panel: a soft notice above every tab.
  const strained = budgets.filter((budget) => budget.state !== 'ok');
  const tabStyle = theme.tablet ? styles.tabFill : null;

  return (
    <>
      <Screen
        testID="developer-panel-screen"
        header={
          <ShellAppBar
            title={screenTitle('developer.panel', m.shell.tabs)}
            titleNode={<SectionTitleSwitch active="developer.panel" />}
            aside={theme.tablet && roomyHeader && settingsShown ? <SettingsSaveActions form={form} /> : undefined}
          />
        }
        bottomInset={false}
        // A tablet does not scroll the page: every panel of a tab scrolls its own content.
        scroll={!theme.tablet}
        maxWidth="full"
        scrollRef={scrollRef}
        onRefresh={refresh}
        refreshing={refreshing}
        footer={!theme.tablet && settingsShown ? <SettingsSaveBar form={form} /> : undefined}
      >
        {data && form ? (
          <>
            <View style={styles.tabsRow}>
              <Segmented<DeveloperPanelTab>
                options={developerPanelTabs(t.tabs).map((item) => ({ value: item.key, label: item.label }))}
                value={active}
                onChange={selectTab}
                accessibilityLabel={t.tabsAria}
                role="tab"
                // Four dictionary labels: never ellipsized — the bar scrolls when they cannot fit.
                scrollable={!theme.tablet}
                style={styles.segments}
                testID="panel-tabs"
              />
              {theme.tablet && !roomyHeader && active === 'settings' ? <SettingsSaveActions form={form} /> : null}
            </View>
            {strained.map((budget) => (
              <Notice
                key={budget.key}
                tone={budget.state === 'out' ? 'error' : 'warning'}
                text={format(m.developer.status.budgetSpent, { name: t.status.budgets[budget.key].label, percent: budget.percent })}
                testID={`panel-budget-notice-${budget.key}`}
              />
            ))}
            {/* Cached values stay on screen when a refresh fails (offline): say so instead of replacing them. */}
            {refreshFailure ? (
              <Notice tone="error" text={errorText(refreshFailure.error, m.developer.panel.refreshFailed)} testID="panel-refresh-error" />
            ) : null}
            {theme.tablet && active === 'settings' && statusRowShown ? (
              <View style={styles.statusLine}>
                <SettingsStatusLine form={form} />
                <RetryWaitLine seconds={form.waitSeconds} testID="settings-wait" />
              </View>
            ) : null}
            {/* Every tab stays mounted: a half-written broadcast or an action result survives a tab switch. */}
            <View style={active === 'status' ? tabStyle : styles.hidden}>
              <StatusTab data={data} monitor={monitor} aiFailures={aiFailures} />
            </View>
            <View style={active === 'actions' ? tabStyle : styles.hidden}>
              <ActionsTab budgets={budgets} shown={active === 'actions' && focused} />
            </View>
            <View style={active === 'broadcast' ? tabStyle : styles.hidden}>
              <BroadcastTab students={data.students} />
            </View>
            <View style={active === 'settings' ? tabStyle : styles.hidden}>
              <SettingsTab form={form} teachers={data.teachers} callsConfigured={data.callsConfigured} />
            </View>
          </>
        ) : isLoadFailed(panel) ? (
          <LoadFailure query={panel} testID="panel-error" />
        ) : (
          <LoadingState variant="cards" count={3} accessibilityLabel={m.common.a11y.loading} testID="panel-loading" />
        )}
      </Screen>
      {/* Beside the screen, whose tree is another one in a narrow window: what is begun in them outlives a turn and a split. */}
      {form ? (
        <PhotoRetentionDialog
          question={form.question}
          pending={form.pending}
          onConfirm={form.confirmRetention}
          onCancel={form.dismissRetention}
          // The policy the parents read takes its term from this very setting.
          note={m.developer.settings.retentionPolicy}
          testID="settings-retention-dialog"
        />
      ) : null}
    </>
  );
}

const useStyles = makeStyles((t) => ({
  tabsRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: t.space.md },
  segments: { flexShrink: 1, flexGrow: t.tablet ? 0 : 1, minWidth: 0 },
  // A tablet tab is a row of panels that runs down to the dock.
  tabFill: { flex: 1, minHeight: 0 },
  statusLine: { gap: t.space.xxs, paddingHorizontal: t.space.xxs },
  hidden: { display: 'none' },
}));

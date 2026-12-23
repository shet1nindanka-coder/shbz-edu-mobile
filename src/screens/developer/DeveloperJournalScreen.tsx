import { FlashList } from '@shopify/flash-list';
import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import { useMemo, useRef, useState } from 'react';
import { Platform, RefreshControl, View } from 'react-native';

import { errorText, qk, useApi } from '@/api';
import type { JournalEntry, JournalExportFormat } from '@/api/types';
import { ActionSheet } from '@/components/action-sheet';
import { LIST_PAGE, ListPageHeader, useListPageStyle } from '@/components/list-page';
import { ListToolbar } from '@/components/list-toolbar';
import { LoadFailure, isLoadFailed, refreshFailureOf } from '@/components/load-failure';
import { ProgressHistorySheet } from '@/components/progress-history';
import { JOURNAL_EXPORT_MAX_ROWS } from '@/domain/journal-export';
import { JOURNAL_STEP } from '@/domain/journal-query';
import { format, useI18n } from '@/i18n';
import { useRefetchOnFocus } from '@/navigation';
import type { ScreenParams } from '@/navigation';
import { Hint, useHintsEnabled } from '@/providers';
import { SectionTitleSwitch, ShellAppBar, screenTitle } from '@/screens/shell';
import { useLatched } from '@/screens/teacher/students';
import { useNowTick } from '@/services/clock';
import { downloadedFileUri, shareFile } from '@/services/files';
import { usePullRefresh } from '@/services/query';
import { makeStyles, useTheme } from '@/theme';
import { Button, Card, EmptyState, IconButton, LoadingState, Notice, Panel, Panels, Screen, SectionCaption, Text } from '@/ui';

import { ListSlice } from './list-slice';
import { JournalDetailBody } from './panel/journal-detail-body';
import { JournalDetailSheet } from './panel/journal-detail-sheet';
import { JournalEntryCard } from './panel/journal-entry-card';
import {
  exportMimeType,
  initialJournalState,
  journalChips,
  journalDays,
  journalGroups,
  journalNarrowed,
  journalPeriodLabel,
  toJournalExportQuery,
  toJournalQuery,
  withJournalActor,
  withJournalChoice,
  withJournalMore,
  withJournalQuery,
  withoutJournalChip,
  withoutJournalFilters,
  type JournalState,
} from './panel/journal-logic';

/** Route params of `developer.journal` (docs/spec/00-unified-contract.md §3; `ScreenParams` in src/navigation/routes.ts). */
export type DeveloperJournalScreenProps = ScreenParams['developer.journal'];

type ProgressRef = NonNullable<JournalEntry['progressRef']>;

type Row = { kind: 'day'; key: string; label: string } | { kind: 'entry'; entry: JournalEntry; first: boolean; last: boolean };

type PageNotice = { tone: 'success' | 'error'; text: string };

/**
 * `developer.journal` (07 §1.10 as changed by 91-sync-developer C7–C8 and 93-sync-developer C3; the site's
 * `/developer/panel/journal`, a feed after GitHub's audit log and Stripe's events): a page of the section
 * «Панель · Журнал · Статистика». The platform's one search pattern on top — the people search (name or
 * surname), the «что показано» sheet (period, sections — several at once —, outcome) and removable chips (also
 * «Кто: …» set from an entry, and the legacy category of an old link) — and the «Выгрузить» menu (CSV / JSON
 * with the page's filters) next to it. The feed is grouped by the user's days, a row is «кто → что» with its
 * time and section; no avatars. A row opens every field of the entry: a sheet on a phone, the panel next to
 * the feed on a tablet. «Показать ещё» by 50 up to 500. On a phone the feed is the page: the header scrolls away
 * with it and the rows run under the dock.
 *
 * `outcome` / `days` (a `dev_errors` notification, 00 §3.3), `section` and `actor` (the statistics' links,
 * 94 §4.3) are the initial filter and stay editable. No realtime, no polling (07 §5).
 */
export function DeveloperJournalScreen({ outcome, days, section, actor }: DeveloperJournalScreenProps) {
  const styles = useStyles();
  const theme = useTheme();
  const api = useApi();
  const { dict, m, locale, zone } = useI18n();
  const hintsOn = useHintsEnabled();
  const t = dict.planner.journal;

  const routeKey = `${outcome ?? ''}|${days ?? ''}|${section ?? ''}|${actor ?? ''}`;
  const [state, setState] = useState<JournalState>(() => initialJournalState({ outcome, days, section, actor }));
  // A new arrival with other params (another notification or link) replaces the filters on screen.
  const [seenRouteKey, setSeenRouteKey] = useState(routeKey);
  if (seenRouteKey !== routeKey) {
    setSeenRouteKey(routeKey);
    setState(initialJournalState({ outcome, days, section, actor }));
  }

  // "Today" of the day captions; a minute is as fine as they show.
  const now = useNowTick(60_000);
  const [detail, setDetail] = useState<JournalEntry | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [history, setHistory] = useState<ProgressRef | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [notice, setNotice] = useState<PageNotice | null>(null);
  // The history chosen in the detail sheet, waiting for that sheet to finish closing.
  const queuedHistory = useRef<ProgressRef | null>(null);
  // «Только этот человек» chosen in the detail sheet, applied when it has closed.
  const queuedActor = useRef<string | null>(null);

  const query = useMemo(() => toJournalQuery(state), [state]);
  const journal = useQuery({
    queryKey: qk('developer', 'getJournal', query),
    queryFn: () => api.developer.getJournal(query),
    // The previous rows stay (dimmed) while the new selection loads, like the site's `.shbz-list-results`.
    placeholderData: keepPreviousData,
  });
  useRefetchOnFocus(journal.refetch);
  const feed = journal.data;
  const entries = useMemo(() => feed?.entries ?? [], [feed]);
  const switching = journal.isPlaceholderData;

  const rows = useMemo<Row[]>(
    () =>
      journalDays(entries, now, dict.planner.common.days, locale, zone).flatMap((day) => [
        { kind: 'day' as const, key: day.key, label: day.label },
        ...day.entries.map((entry, index) => ({
          kind: 'entry' as const,
          entry,
          first: index === 0,
          last: index === day.entries.length - 1,
        })),
      ]),
    [entries, now, dict.planner.common.days, locale, zone],
  );

  const { refreshing, refresh } = usePullRefresh([journal]);
  const refreshFailure = refreshFailureOf(journal);
  const listStyle = useListPageStyle();

  const exporter = useMutation({
    mutationFn: async (kind: JournalExportFormat) => {
      const file = await api.developer.exportJournal(toJournalExportQuery(state), kind);
      const uri = await downloadedFileUri(file);
      return shareFile({ uri, mimeType: exportMimeType(kind), name: file.fileName });
    },
    onSuccess: (result) => {
      // A dismissed share sheet is fine; only a device that cannot share at all is worth a word.
      if (!result.ok && result.reason !== 'covered') setNotice({ tone: 'error', text: m.developer.journal.exportFailed });
    },
    onError: (failure) => setNotice({ tone: 'error', text: errorText(failure, m.developer.journal.exportFailed) }),
  });

  const openDetail = (entry: JournalEntry) => {
    setDetail(entry);
    // A tablet shows the entry in the panel next to the list; only a phone needs the sheet.
    if (!theme.tablet) setDetailOpen(true);
  };
  const openHistory = (ref: ProgressRef) => {
    if (!detailOpen) {
      setHistory(ref);
      setHistoryOpen(true);
      return;
    }
    // One sheet at a time, and strictly one after the other (iOS refuses a second modal while the first is
    // still on screen): the history opens from `onClosed` of the detail sheet.
    queuedHistory.current = ref;
    setDetailOpen(false);
  };
  const onlyActor = (actorId: string) => {
    if (!detailOpen) {
      setState((current) => withJournalActor(current, actorId));
      return;
    }
    queuedActor.current = actorId;
    setDetailOpen(false);
  };
  const onDetailClosed = () => {
    setDetail(null);
    const actor = queuedActor.current;
    queuedActor.current = null;
    if (actor) setState((current) => withJournalActor(current, actor));
    const ref = queuedHistory.current;
    queuedHistory.current = null;
    if (!ref) return;
    setHistory(ref);
    setHistoryOpen(true);
  };

  // The entry of the tablet panel: the tapped one while it is still in the feed, else the newest.
  const shownEntry = theme.tablet ? (entries.find((entry) => entry.id === detail?.id) ?? entries[0] ?? null) : null;
  const chips = journalChips(state, feed?.actorName ?? null, t);
  const narrowed = journalNarrowed(state);
  // A search or a filter that finds nothing leaves the entry that was there: the panel would vanish and the search field
  // stretch over the whole window while it is typed in.
  const lastEntry = useLatched(shownEntry);
  const besideEntry = shownEntry ?? (feed && narrowed ? lastEntry : null);

  const toolbar = (
    <ListToolbar
      search={{
        value: state.q,
        onChange: (q) => setState((current) => withJournalQuery(current, q)),
        placeholder: t.searchPlaceholder,
        accessibilityLabel: t.searchAria,
        clearLabel: t.searchClear,
      }}
      triggerLabel={journalPeriodLabel(state.days, t, locale, m.developer.journal.periodForms)}
      count={feed ? feed.total : null}
      panelTitle={t.panelTitle}
      groups={journalGroups(state, t)}
      onSelect={(key, value) => setState((current) => withJournalChoice(current, key, value))}
      chips={chips}
      onRemoveChip={(key) => setState((current) => withoutJournalChip(current, key))}
      onReset={() => setState(withoutJournalFilters())}
      resetLabel={m.developer.journal.resetFilters}
      doneLabel={dict.students.toolbar.done}
      removeChipLabel={dict.students.toolbar.removeFilter}
      // «Найдено: 0» would say the empty state's line a second time.
      foundLabel={feed && state.q.trim() && feed.total > 0 ? format(t.found, { n: feed.total }) : null}
      aside={
        <IconButton
          icon="download"
          accessibilityLabel={t.export.title}
          disabled={exporter.isPending}
          onPress={() => setExportOpen(true)}
          testID="journal-export-open"
        />
      }
      testID="journal-toolbar"
    />
  );

  const appBar = <ShellAppBar title={screenTitle('developer.journal', m.shell.tabs)} titleNode={<SectionTitleSwitch active="developer.journal" />} />;
  const header = (
    <View style={[styles.header, theme.tablet ? styles.headerPanel : null]}>
      {feed ? (
        <Hint>
          <Text variant="small" color="textMuted" testID="journal-intro">
            {format(t.intro, { days: feed.retentionDays })}
          </Text>
        </Hint>
      ) : null}
      {notice ? (
        <Notice
          tone={notice.tone}
          text={notice.text}
          onDismiss={() => setNotice(null)}
          dismissLabel={m.common.actions.close}
          testID="journal-notice"
        />
      ) : null}
      {toolbar}
      {/* Loaded rows stay on screen when a refresh fails (offline): say so instead of replacing them. */}
      {refreshFailure && feed ? (
        <Notice tone="error" text={errorText(refreshFailure.error, m.developer.journal.refreshFailed)} testID="journal-refresh-error" />
      ) : null}
    </View>
  );

  // The toolbar already counts the feed («За неделю 12»): how much of it is on screen is said only for one longer than a portion.
  const footer =
    feed && entries.length > 0 && feed.total > JOURNAL_STEP ? (
      <View style={[styles.footer, theme.tablet ? styles.footerPanel : null]}>
        <Text variant="small" color="textMuted" align="center" testID="journal-shown">
          {format(t.shownOf, { shown: entries.length, total: feed.total })}
        </Text>
        {feed.nextShow !== null ? (
          <Button
            label={t.showMore}
            variant="outline"
            loading={switching}
            onPress={() => setState((current) => withJournalMore(current, feed.nextShow))}
            testID="journal-more"
          />
        ) : feed.total > entries.length ? (
          <Text variant="small" color="textMuted" align="center" testID="journal-refine">
            {t.refine}
          </Text>
        ) : null}
      </View>
    ) : null;

  const empty = feed ? (
    <View style={theme.tablet ? styles.bodyPanel : null}>
      <EmptyState
        variant={theme.tablet ? 'plain' : 'panel'}
        title={narrowed ? t.emptyFiltered : t.empty}
        // The why of an empty feed is a hint (design doc §1a): with hints off the title alone.
        hint={narrowed && hintsOn ? t.emptyFilteredHint : undefined}
        action={
          narrowed ? (
            <Button
              label={m.developer.journal.resetFilters}
              variant="outline"
              onPress={() => setState(withoutJournalFilters())}
              testID="journal-empty-reset"
            />
          ) : undefined
        }
        testID="journal-empty"
      />
    </View>
  ) : (
    <View style={theme.tablet ? styles.bodyPanel : null}>
      {isLoadFailed(journal) ? (
        <LoadFailure query={journal} testID="journal-error" />
      ) : (
        <LoadingState variant="list" count={6} accessibilityLabel={m.common.a11y.loading} testID="journal-loading" />
      )}
    </View>
  );

  const list = (
    <FlashList
      data={rows}
      keyExtractor={(row) => (row.kind === 'day' ? `d:${row.key}` : row.entry.id)}
      getItemType={(row) => row.kind}
      renderItem={({ item }) =>
        item.kind === 'day' ? (
          <SectionCaption style={[styles.day, theme.tablet ? styles.dayPanel : null]} testID={`journal-day-${item.key}`}>
            {item.label}
          </SectionCaption>
        ) : (
          <View style={switching ? styles.stale : null} testID={`journal-entry-${item.entry.id}`}>
            <ListSlice first={item.first} last={item.last} inCard={theme.tablet}>
              <JournalEntryCard entry={item.entry} divider={!item.last} selected={shownEntry?.id === item.entry.id} onOpen={openDetail} />
            </ListSlice>
          </View>
        )
      }
      // The selected row and the dimming live outside the entries.
      extraData={[switching, shownEntry?.id, locale, zone]}
      ListHeaderComponent={
        theme.tablet ? (
          header
        ) : (
          <>
            <ListPageHeader>{appBar}</ListPageHeader>
            {header}
          </>
        )
      }
      ListEmptyComponent={empty}
      ListFooterComponent={footer}
      contentContainerStyle={theme.tablet ? styles.panelContent : listStyle}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      // On web any scroll event counts as a drag and would blur the search field while it is typed in.
      keyboardDismissMode={Platform.select({ ios: 'interactive', android: 'on-drag', default: 'none' })}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={refresh}
          tintColor={theme.colors.accentSolid}
          colors={[theme.colors.accentSolid]}
          progressBackgroundColor={theme.colors.cardBg}
        />
      }
      testID="journal-list"
    />
  );

  return (
    <Screen
      testID="developer-journal-screen"
      maxWidth="full"
      // A tablet: two panels down to the dock under a fixed header. A phone: the list is the page.
      {...(theme.tablet ? { header: appBar, scroll: false, bottomInset: false } : LIST_PAGE)}
    >
      {theme.tablet ? (
        <Panels>
          {/* Not a `Panel`: that one scrolls its children, and this list scrolls (and virtualises) itself. */}
          <Card padded={false} style={styles.listPanel}>
            {list}
          </Card>
          {besideEntry ? (
            <Panel weight={2} testID="journal-detail-panel">
              <Text variant="sectionTitle" accessibilityRole="header">
                {`${besideEntry.actorName ?? t.system} · ${besideEntry.actionLabel ?? besideEntry.action}`}
              </Text>
              <JournalDetailBody
                entry={besideEntry}
                onOpenHistory={openHistory}
                onOnlyActor={state.actor === besideEntry.actorId ? undefined : onlyActor}
              />
            </Panel>
          ) : feed || isLoadFailed(journal) ? null : (
            // The place of the entry while the feed loads: the first panel does not shrink when it arrives.
            <Panel weight={2}>
              <LoadingState variant="list" count={3} accessibilityLabel={m.common.a11y.loading} />
            </Panel>
          )}
        </Panels>
      ) : (
        list
      )}

      <JournalDetailSheet
        entry={detail}
        visible={detailOpen}
        onClose={() => setDetailOpen(false)}
        onClosed={onDetailClosed}
        onOpenHistory={openHistory}
        onOnlyActor={detail && state.actor === detail.actorId ? undefined : onlyActor}
      />
      <ActionSheet
        visible={exportOpen}
        title={`${t.export.title} · ${format(m.developer.journal.exportLimit, { max: JOURNAL_EXPORT_MAX_ROWS })}`}
        actions={[
          { key: 'csv', label: t.export.csv, icon: 'download', disabled: exporter.isPending, onPress: () => exporter.mutate('csv') },
          { key: 'json', label: t.export.json, icon: 'download', disabled: exporter.isPending, onPress: () => exporter.mutate('json') },
        ]}
        onClose={() => setExportOpen(false)}
        testID="journal-export"
      />
      {history ? (
        <ProgressHistorySheet
          studentId={history.studentId}
          homeworkNumberId={history.homeworkNumberId}
          visible={historyOpen}
          onClose={() => setHistoryOpen(false)}
          testID="journal-history-sheet"
        />
      ) : null}
    </Screen>
  );
}

const useStyles = makeStyles((t) => ({
  header: { gap: t.space.sm, paddingBottom: t.space.xs },
  headerPanel: { paddingHorizontal: t.space.card, paddingTop: t.space.card },
  day: { paddingTop: t.space.md, paddingBottom: t.space.sm },
  dayPanel: { paddingHorizontal: t.space.card },
  // Rows of the previous selection, while the new one loads.
  stale: { opacity: 0.55 },
  footer: { gap: t.space.md, paddingTop: t.space.md },
  footerPanel: { paddingHorizontal: t.space.card, paddingBottom: t.space.card },
  bodyPanel: { paddingHorizontal: t.space.card, paddingTop: t.space.md },
  // Tablet: the list is the content of the left panel, a card that runs down to the dock.
  listPanel: { flex: 3, minWidth: 0, minHeight: 0, overflow: 'hidden' },
  panelContent: { paddingBottom: t.space.lg },
}));

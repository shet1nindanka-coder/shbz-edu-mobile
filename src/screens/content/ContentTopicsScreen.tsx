import { useQuery } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { View, type ScrollViewInstance } from 'react-native';

import { errorText, qk, useApi } from '@/api';
import type { TopicListItem } from '@/api/types';
import { useChosenRow } from '@/components/chosen-row';
import { LoadFailure, loadFailureOf, refreshFailureOf } from '@/components/load-failure';
import { TopicSearchField } from '@/components/topic-search-field';
import { useI18n } from '@/i18n';
import { tabsForRole, useAppNavigation, useRefetchOnFocus, useSectionOpened, useStillHere } from '@/navigation';
import { useCurrentUser } from '@/providers';
import { DetailAppBar, ShellAppBar, screenTitle } from '@/screens/shell';
import { usePullRefresh } from '@/services/query';
import { makeStyles, useTheme } from '@/theme';
import { Button, EmptyState, IconButton, ListCard, LoadingState, Notice, Panel, Panels, Screen } from '@/ui';

import { CreateTopicSheet } from './browse/create-topic-sheet';
import { ReorderSheet } from './browse/reorder-sheet';
import { TopicDetailPanel } from './browse/topic-detail-panel';
import { TOPIC_SEARCH_FROM, topicsFound } from './browse/topic-list-logic';
import { TopicRow } from './browse/topic-row';
import { DeleteTopicDialog } from './shared/delete-topic-dialog';
import { useTopicsFlash } from './shared/topics-flash';

type ListNotice = { tone: 'success' | 'error'; text: string };

/**
 * `content.topics` (docs/spec/07-developer-content.md §1.1; layout: docs/design/glass-over-paper.md §7):
 * the shared topic bank as rows of one card. A TEACHER browses it read-only; for a DEVELOPER it is the
 * home tab and also the place to create topics (AI import or the manual form) and change their order —
 * both behind the buttons of the header. A row is the title and the count of numbers (§1a), «номеров пока нет» when there is
 * none. From six topics on a search by the title stands first, as in the pupil's «Теория». A phone opens a topic as a pushed screen; a tablet shows the
 * selected topic in the panel next to the list: the one opened last, also when the window has grown since, and in a window that became
 * narrow its row stays marked (`useChosenRow`).
 */
export function ContentTopicsScreen() {
  const styles = useStyles();
  const theme = useTheme();
  const api = useApi();
  const { dict, m } = useI18n();
  const t = dict.topics.list;
  const user = useCurrentUser();
  const navigation = useAppNavigation();
  const stillHere = useStillHere();
  const isDeveloper = user.role === 'DEVELOPER';
  // A section of the role's tab navigator; anywhere else the list would be a pushed screen.
  const isTabRoot = tabsForRole(user.role).some((tab) => tab.section === 'content.topics');
  const title = screenTitle('content.topics', m.shell.tabs);

  // One banner at a time: a new message replaces the one on screen.
  const [notice, setNotice] = useState<ListNotice | null>(null);
  // A topic deleted from its own screen leaves a message for the list (the site's `?deleted=1`). The list
  // takes it into its own state: it is shown once, to the account that deleted the topic.
  useTopicsFlash((flash) => setNotice({ tone: 'success', text: flash === 'deleted' ? t.notices.deleted : t.notices.created }));
  const [createOpen, setCreateOpen] = useState(false);
  const [reorderOpen, setReorderOpen] = useState(false);
  const [deleting, setDeleting] = useState<{ id: string; title: string } | null>(null);
  // The topic opened last: a tablet shows it in the panel; until one is opened (or once it is gone) the first topic is there.
  const [pickedId, setPickedId] = useState<string | null>(null);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const panelRef = useRef<ScrollViewInstance>(null);
  // The number read beside the tiles, by topic: gone back to a topic, the teacher finds the one he was at.
  const [numberOf, setNumberOf] = useState<Readonly<Record<string, string>>>({});
  const chosen = useChosenRow(pickedId, scrollRef, panelRef);

  const topics = useQuery({ queryKey: qk('content', 'listTopics'), queryFn: () => api.content.listTopics() });
  const list = topics.data;
  const failure = loadFailureOf(topics);
  const refreshFailure = refreshFailureOf(topics);
  // Realtime `topic-content-changed` comes first; a list that stayed mounted under another screen also asks
  // again when it is returned to (00 §2.3).
  useRefetchOnFocus([topics]);
  const { refreshing, refresh } = usePullRefresh([topics]);

  const selected = theme.tablet && list ? (list.find((topic) => topic.id === pickedId) ?? list[0]) : undefined;
  const open = (topic: TopicListItem) => {
    chosen.unmark();
    setPickedId(topic.id);
    if (!theme.tablet) navigation.push({ screen: 'content.topic', topicId: topic.id });
  };

  // The main action keeps its two words; changing the order is a secondary one — an icon with a spoken name.
  const actions = isDeveloper ? (
    <View style={styles.actions}>
      <Button label={t.newTopic} leftIcon="plus" onPress={() => setCreateOpen(true)} style={styles.action} testID="topics-create" />
      {list && list.length > 1 ? (
        // Among the round buttons of a tablet's header it is one of them; on a phone it shares a row with «Новая тема».
        <IconButton icon="list" variant={theme.tablet ? 'glass' : 'circle'} accessibilityLabel={m.content.reorder.title} onPress={() => setReorderOpen(true)} testID="topics-reorder" />
      ) : null}
    </View>
  ) : undefined;

  // Filtered on the device; the topic shown beside the list stays whatever is typed.
  const [typed, setTyped] = useState('');
  // Opened from the dock the section is whole: «Ничего не нашлось» of an hour ago stood in its place (Анна, round 9). «Назад» from a topic keeps it.
  useSectionOpened('content.topics', () => setTyped(''));
  const searches = (list?.length ?? 0) >= TOPIC_SEARCH_FROM;
  const found = topicsFound(list ?? [], searches ? typed : '');
  const search = searches ? <TopicSearchField value={typed} onChange={setTyped} testID="topics-search" /> : null;
  const nothing = found.length === 0 ? <EmptyState variant={theme.tablet ? 'plain' : 'panel'} inset={theme.tablet ? theme.space.card : undefined} title={m.common.nothingFound} testID="topics-nothing-found" /> : null;

  const rows = found.map((topic, index, all) => (
    <TopicRow
      key={topic.id}
      topic={topic}
      onOpen={open}
      selected={topic.id === (theme.tablet ? selected?.id : chosen.markedId)}
      divider={index < all.length - 1}
      rowRef={topic.id === chosen.rowId ? chosen.rowRef : undefined}
    />
  ));

  return (
    <>
      <Screen
        testID="content-topics-screen"
        header={isTabRoot ? <ShellAppBar title={title} aside={actions} /> : <DetailAppBar title={title} aside={actions} />}
        // A tablet page does not scroll: each panel scrolls its own content down to the dock.
        scroll={!theme.tablet}
        scrollRef={scrollRef}
        maxWidth="full"
        onRefresh={refresh}
        refreshing={refreshing}
      >
        {list ? (
          <>
            {notice ? (
              <Notice tone={notice.tone} text={notice.text} onDismiss={() => setNotice(null)} dismissLabel={m.common.actions.close} testID="topics-notice" />
            ) : null}
            {/* Cached topics stay on screen when a refresh fails (offline): say so instead of replacing them. */}
            {refreshFailure ? <Notice tone="error" text={errorText(refreshFailure.error, m.common.errors.generic)} testID="topics-refresh-error" /> : null}

            {list.length === 0 ? (
              <EmptyState title={t.empty} testID="topics-empty" />
            ) : theme.tablet ? (
              <Panels>
                <Panel weight={2} padded={false} header={search ? <View style={styles.search}>{search}</View> : undefined} scrollRef={panelRef} contentStyle={styles.listPanel} testID="topics-list">
                  {nothing ?? rows}
                </Panel>
                {selected ? (
                  <TopicDetailPanel
                    // Another topic starts with its own sheet state.
                    key={selected.id}
                    topicId={selected.id}
                    title={selected.title}
                    isDeveloper={isDeveloper}
                    numberId={numberOf[selected.id] ?? null}
                    onChooseNumber={(numberId) => setNumberOf((current) => ({ ...current, [selected.id]: numberId }))}
                    onDelete={setDeleting}
                  />
                ) : null}
              </Panels>
            ) : (
              <>
                {search}
                {nothing ?? <ListCard testID="topics-list">{rows}</ListCard>}
              </>
            )}
          </>
        ) : failure ? (
          <LoadFailure query={topics} testID="topics-error" />
        ) : (
          <LoadingState variant="list" count={6} accessibilityLabel={m.common.a11y.loading} testID="topics-loading" />
        )}
      </Screen>
      {/* Beside the screen, whose tree is another one in a narrow window: what is begun in them outlives a turn and a split. */}
      {isDeveloper ? (
        <>
          <CreateTopicSheet
            visible={createOpen}
            onClose={() => setCreateOpen(false)}
            onCreated={() => {
              setCreateOpen(false);
              setNotice({ tone: 'success', text: t.notices.created });
            }}
            onImported={(topicId) => {
              setCreateOpen(false);
              // A topic created by import has no files: the developer attaches them on the edit screen. An
              // import that finished after the user went elsewhere does not pull them back: the list says it.
              if (stillHere()) navigation.open({ screen: 'content.topicEdit', topicId });
              else setNotice({ tone: 'success', text: t.notices.created });
            }}
          />
          <ReorderSheet
            visible={reorderOpen}
            topics={list ?? []}
            onClose={() => setReorderOpen(false)}
            onSaved={() => {
              setReorderOpen(false);
              setNotice({ tone: 'success', text: m.content.reorder.saved });
            }}
          />
          <DeleteTopicDialog
            topic={deleting}
            onClose={() => setDeleting(null)}
            onDeleted={() => {
              setDeleting(null);
              setNotice({ tone: 'success', text: t.notices.deleted });
            }}
          />
        </>
      ) : null}
    </>
  );
}

const useStyles = makeStyles((t) => ({
  // Under the title on a phone «Новая тема» takes the row and the order button stays a square; on a tablet
  // both keep their own width.
  actions: { flexDirection: 'row', alignItems: 'center', gap: t.space.sm },
  action: t.tablet ? {} : { flexGrow: 1 },
  // A panel of rows: they bring their own padding and hairlines, the panel adds only the card's edge.
  search: { paddingHorizontal: t.space.card, paddingTop: t.space.lg, paddingBottom: t.space.xs },
  listPanel: { gap: 0, paddingTop: t.space.sm, paddingBottom: t.space.sm },
}));

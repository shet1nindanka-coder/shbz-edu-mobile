import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

import { errorText, isNotFoundError, qk, useApi } from '@/api';
import type { TopicNumber } from '@/api/types';
import type { ViewerFile } from '@/components/files';
import { MoreButton } from '@/components/action-sheet';
import { LoadFailure, loadFailureOf, refreshFailureOf } from '@/components/load-failure';
import { useI18n } from '@/i18n';
import { useAppNavigation, useRefetchOnFocus, useScreenFocused, useStillHere, type ScreenParams } from '@/navigation';
import { useCurrentUser } from '@/providers';
import { DetailAppBar, NotFoundScreen } from '@/screens/shell';
import { usePullRefresh } from '@/services/query';
import { useTheme } from '@/theme';
import { Divider, LoadingState, Notice, Panel, Panels, Screen } from '@/ui';

import { NumberReading } from './browse/number-reading';
import { TopicActionsSheet } from './browse/topic-actions-sheet';
import { TopicFiles } from './browse/topic-files';
import { TopicNumbers } from './browse/topic-numbers';
import { DeleteTopicDialog } from './shared/delete-topic-dialog';
import { clearTopicNumber, markNumberOpened, peekTopicNumber } from './shared/editor-links';
import { isTopicLeaving, postTopicDeleted } from './shared/topics-flash';

/** Route params of `content.topic` (docs/spec/00-unified-contract.md §3; `ScreenParams` in src/navigation/routes.ts). */
export type ContentTopicScreenProps = ScreenParams['content.topic'];

/**
 * `content.topic` (docs/spec/07-developer-content.md §1.2; layout: docs/design/glass-over-paper.md §7): the
 * topic as a student gets it — the theory and tasks files — and its numbers as a grid of tiles; a tile
 * opens the number with its statement and answer. A tablet reads the chosen number right here, in the wide half, with the files and the
 * tiles in the other one: it was the same picture as the right half of «Темы», and half empty. The two cards carry no titles (§1a): rows
 * and tiles say what they are; the description stands with the title, in the header. Read-only for both roles; a
 * DEVELOPER additionally gets the «⋯» with the way to the editor and «Удалить тему».
 */
export function ContentTopicScreen({ topicId }: ContentTopicScreenProps) {
  const theme = useTheme();
  const api = useApi();
  const { m } = useI18n();
  const user = useCurrentUser();
  const navigation = useAppNavigation();
  const stillHere = useStillHere();
  const isDeveloper = user.role === 'DEVELOPER';

  const [actionsOpen, setActionsOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  // The number read beside the tiles of a tablet: the one he has come from; null — the first one. The page may lie open already.
  const [numberId, setNumberId] = useState<string | null>(() => peekTopicNumber(topicId));
  const focused = useScreenFocused();
  useEffect(() => {
    if (!focused) return;
    const asked = peekTopicNumber(topicId);
    clearTopicNumber();
    if (asked === null) return;
    const frame = requestAnimationFrame(() => setNumberId(asked));
    return () => cancelAnimationFrame(frame);
  }, [focused, topicId]);
  // Deleted from this screen: it is on its way out, so the 404 of the last refetch is not news.
  const [deleted, setDeleted] = useState(false);

  const detail = useQuery({ queryKey: qk('content', 'getTopic', topicId), queryFn: () => api.content.getTopic(topicId) });
  const data = detail.data;
  const failure = loadFailureOf(detail);
  const refreshFailure = refreshFailureOf(detail);
  // The screen stays mounted under the editor and the number screen: realtime first, and a stale topic is
  // asked again when the screen is returned to (00 §2.3).
  useRefetchOnFocus([detail]);
  const { refreshing, refresh } = usePullRefresh([detail]);

  // The topic is gone (deleted by another developer, or from the editor above this screen): a 404 is the
  // not-found state whether or not a copy is cached (90-addendum-1 A.3 rule 6) — files, numbers and answers
  // of a deleted topic must not stay on screen. Deleted from this very screen or from its editor a moment
  // ago, it is already on its way out.
  if (!deleted && !isTopicLeaving(topicId) && isNotFoundError(detail.error)) return <NotFoundScreen />;

  const openFile = (file: ViewerFile, title: string) => navigation.openFiles([file], { title });
  const openNumber = (entry: TopicNumber) => {
    // A window that grows meanwhile shows the number that was opened.
    setNumberId(entry.id);
    markNumberOpened(topicId, entry.number, 'topic');
    navigation.push({ screen: 'content.number', topicId, number: entry.number });
  };

  const topic = data?.topic;
  // A topic without numbers has nothing to read: its two panels are the files and the word about it.
  const chosen = theme.tablet ? (topic?.homeworkNumbers.find((entry) => entry.id === numberId) ?? topic?.homeworkNumbers[0] ?? null) : null;

  return (
    <>
      <Screen
        testID="content-topic-screen"
        header={
          <DetailAppBar
            // «Тема» stands in until the topic is read.
            title={topic?.title ?? m.content.topic.title}
            subtitle={topic?.description || undefined}
            backTitle={m.shell.tabs.topics}
            right={
              isDeveloper && topic ? (
                <MoreButton variant="glass" name={topic.title} onPress={() => setActionsOpen(true)} testID="topic-actions" />
              ) : undefined
            }
          />
        }
        // A tablet page does not scroll: each panel scrolls its own content down to the dock.
        scroll={!theme.tablet}
        maxWidth="full"
        onRefresh={refresh}
        refreshing={refreshing}
      >
        {topic ? (
          <>
            {refreshFailure && !deleted && !isTopicLeaving(topicId) ? (
              <Notice tone="error" text={errorText(refreshFailure.error, m.common.errors.generic)} testID="topic-refresh-error" />
            ) : null}
            <Panels>
              <Panel weight={2} testID="topic-materials">
                <TopicFiles theoryFile={topic.theoryFile} homeworkFile={topic.homeworkFile} onOpen={openFile} />
                {chosen ? (
                  <>
                    <Divider color="rowBorder" />
                    <TopicNumbers numbers={topic.homeworkNumbers} selectedId={chosen.id} onPressNumber={(entry) => (entry.id === chosen.id ? openNumber(entry) : setNumberId(entry.id))} />
                  </>
                ) : null}
              </Panel>
              <Panel weight={3} testID="topic-numbers">
                {chosen ? <NumberReading number={chosen} onOpen={openNumber} /> : <TopicNumbers numbers={topic.homeworkNumbers} onPressNumber={openNumber} />}
              </Panel>
            </Panels>
          </>
        ) : failure ? (
          <LoadFailure query={detail} testID="topic-error" />
        ) : (
          <LoadingState variant="cards" count={2} accessibilityLabel={m.common.a11y.loading} testID="topic-loading" />
        )}
      </Screen>
      {/* Beside the screen, whose tree is another one in a narrow window: what is begun in them outlives a turn and a split. */}
      {isDeveloper ? (
        <>
          <TopicActionsSheet
            visible={actionsOpen}
            title={topic?.title ?? m.content.topic.title}
            onClose={() => setActionsOpen(false)}
            other="edit"
            onOther={() => navigation.open({ screen: 'content.topicEdit', topicId })}
            onDelete={() => setDeleteOpen(true)}
          />
          <DeleteTopicDialog
            topic={deleteOpen && topic ? { id: topic.id, title: topic.title } : null}
            onClose={() => setDeleteOpen(false)}
            onDeleted={() => {
              setDeleteOpen(false);
              setDeleted(true);
              // Back to the list, as the site's redirect does; the list shows «Тема успешно удалена».
              postTopicDeleted(topicId);
              // Answered after the user went elsewhere: the screen shows the gone state on return instead.
              if (stillHere()) navigation.open({ screen: 'content.topics' });
            }}
          />
        </>
      ) : null}
    </>
  );
}

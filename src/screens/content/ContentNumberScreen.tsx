import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

import { errorText, isNotFoundError, qk, useApi } from '@/api';
import type { NumberDetail } from '@/api/types';
import { MoreButton } from '@/components/action-sheet';
import { LoadFailure, loadFailureOf, refreshFailureOf } from '@/components/load-failure';
import { MathContent } from '@/components/math';
import { format, useI18n } from '@/i18n';
import { useAppNavigation, useRefetchOnFocus, type ScreenParams } from '@/navigation';
import { Hint, useCurrentUser } from '@/providers';
import { DetailAppBar, NotFoundScreen, NumberSearchButton } from '@/screens/shell';
import { usePullRefresh } from '@/services/query';
import { makeStyles, useTheme } from '@/theme';
import { Icon, LoadingState, Notice, Panel, Panels, PressableScale, Screen, Segmented, Text } from '@/ui';

import { LatexEditorBlock } from './browse/latex-editor-block';
import { NumberActionsSheet } from './browse/number-actions-sheet';
import { clearNumberOrigin, peekNumberOrigin, requestEditorFocus, requestTopicNumber } from './shared/editor-links';
import { hasLatex } from './shared/number-fill-status';
import type { NumberPart } from './shared/number-text';
import { isTopicLeaving } from './shared/topics-flash';

/** Route params of `content.number` (docs/spec/00-unified-contract.md §3; `ScreenParams` in src/navigation/routes.ts). */
export type ContentNumberScreenProps = ScreenParams['content.number'];

/**
 * `content.number` (docs/spec/07-developer-content.md §1.4b; layout: docs/design/glass-over-paper.md §7):
 * one number of a topic — opened from the topic's tiles and from the staff number search. The number is
 * the title; a TEACHER reads the statement and the answer (shown at once): the statement is the first card under the title
 * and has no caption, the second card says «Ответ» — two alike cards could not be told apart (98 §3.7); a DEVELOPER edits
 * both as LaTeX with a live preview — one editor at a time on a phone — and deletes a saved value from the «⋯» of the
 * header, which also leads to the editor of the topic and is there whatever is saved (99 §6.4). What he typed and did not
 * save waits in memory (`LatexEditorBlock`). A tablet puts the two side by side.
 *
 * One way back, «‹ Назад»: the screen below is the topic, its editor or whatever the number search was opened over. Only
 * a teacher who came from the search or by a link also has a way on, «Открыть тему ›»: the site's «← К теме» was a second arrow to the
 * left in one row with «‹ Назад».
 */
export function ContentNumberScreen({ topicId, number }: ContentNumberScreenProps) {
  const styles = useStyles();
  const theme = useTheme();
  const api = useApi();
  const queryClient = useQueryClient();
  const { dict, m } = useI18n();
  const t = dict.topics.singleNumber;
  const v = dict.topics.viewNumbers;
  const user = useCurrentUser();
  const navigation = useAppNavigation();
  const isDeveloper = user.role === 'DEVELOPER';
  // The page of the topic right below this screen, when it is one that opened it.
  const [origin] = useState(() => peekNumberOrigin(topicId, number));
  useEffect(() => clearNumberOrigin(), []);
  const [part, setPart] = useState<NumberPart>('condition');
  const [actionsOpen, setActionsOpen] = useState(false);
  // The value whose deletion is being confirmed; its editor owns the dialog, the request and what came of it.
  const [deleting, setDeleting] = useState<NumberPart | null>(null);

  const key = qk('content', 'getNumber', topicId, number);
  const detail = useQuery({ queryKey: key, queryFn: () => api.content.getNumber(topicId, number) });
  const data = detail.data;
  const failure = loadFailureOf(detail);
  const refreshFailure = refreshFailureOf(detail);

  // Realtime first; a stale number is asked again when the screen is returned to (00 §2.3).
  useRefetchOnFocus([detail]);
  const { refreshing, refresh } = usePullRefresh([detail]);

  // The number or its topic is gone: the not-found state, cached copy or not (90-addendum-1 A.3 rule 6).
  // (A topic deleted from its editor a moment ago is closing its screens: no "not found" flash on the way.)
  if (!isTopicLeaving(topicId) && isNotFoundError(detail.error)) return <NotFoundScreen />;

  // The stored value is shown at once; everything else that renders statements is refetched.
  const applyChange = (patch: Partial<Pick<NumberDetail['number'], 'conditionLatex' | 'answerLatex'>>) => {
    queryClient.setQueryData<NumberDetail>(key, (current) => (current ? { ...current, number: { ...current.number, ...patch } } : current));
    void queryClient.invalidateQueries({ queryKey: qk('content') });
  };

  // The recorded spelling («010203») comes from the server; the route may carry another spelling of it.
  const recorded = data?.number.number ?? number;
  // The site's back link (07 §1.4b) leads a teacher to the topic and a developer to the statements-and-answers section
  // of its editor, on the page of this number. Here it is offered only where the header's "back" does not lead there, as a way on.
  const openEditor = () => {
    requestEditorFocus(topicId, recorded);
    navigation.open({ screen: 'content.topicEdit', topicId });
  };

  const title = format(t.title, { number: recorded });
  const hasCondition = hasLatex(data?.number.conditionLatex);
  const hasAnswer = hasLatex(data?.number.answerLatex);
  const askDelete = (kind: NumberPart) => {
    // On a phone the result is said in the editor of the value: bring it on screen first.
    setPart(kind);
    setDeleting(kind);
  };

  // Under the title: the topic the number belongs to. How much of it is filled shows in the editors.
  const subtitle = data?.topic.title;
  const toTopic =
    data && !isDeveloper && origin === null ? (
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={m.content.number.openTopic}
        scaleTo={1}
        hitSlop={{ top: theme.space.md, bottom: theme.space.md, left: theme.space.sm, right: theme.space.sm }}
        onPress={() => {
          requestTopicNumber(topicId, data.number.id);
          navigation.open({ screen: 'content.topic', topicId });
        }}
        pressedStyle={styles.pressed}
        testID="number-open-topic"
        style={styles.toTopic}
      >
        <Text variant="link" color="accentSolid">
          {m.content.number.openTopic}
        </Text>
        <Icon name="chevronRight" size={theme.sizes.icon.sm} color="accentSolid" />
      </PressableScale>
    ) : null;
  const hasActions = isDeveloper && data !== undefined;
  // A phone has room for one editor: the switch sits in the header; a tablet shows both panels.
  const parts =
    isDeveloper && data && !theme.tablet ? (
      <Segmented<NumberPart>
        options={[
          { value: 'condition', label: m.content.number.condition },
          { value: 'answer', label: v.answer },
        ]}
        value={part}
        onChange={setPart}
        accessibilityLabel={t.sectionTitle}
        role="tab"
        fill
        testID="number-parts"
      />
    ) : undefined;

  return (
    <>
      <Screen
        testID="content-number-screen"
        header={
          <DetailAppBar
            title={title}
            subtitle={subtitle}
            backTitle={m.common.back}
            // Numbers are looked up one after another: the search is here too, not only on the page behind this one.
            right={
              <>
                <NumberSearchButton />
                {hasActions ? <MoreButton variant="glass" name={title} onPress={() => setActionsOpen(true)} testID="number-actions" /> : null}
              </>
            }
            aside={theme.tablet ? toTopic : parts}
          />
        }
        // A tablet page does not scroll: each panel scrolls its own content down to the dock.
        scroll={!theme.tablet}
        maxWidth="full"
        onRefresh={refresh}
        refreshing={refreshing}
      >
        {data ? (
          <>
            {refreshFailure ? <Notice tone="error" text={errorText(refreshFailure.error, m.common.errors.generic)} testID="number-refresh-error" /> : null}

            {isDeveloper ? (
              <>
                {/* The screen's one hint: how formulas are written. */}
                <Hint>
                  <Text variant="hint">{dict.topics.edit.answersDescription}</Text>
                </Hint>
                <Panels>
                  {/* Both editors stay mounted: a draft typed in one survives a look at the other. */}
                  <Panel style={!theme.tablet && part !== 'condition' ? styles.hidden : undefined} testID="latex-condition">
                    <LatexEditorBlock
                      // A new number (another route) must not inherit the previous draft.
                      key={`condition-${data.number.id}`}
                      kind="condition"
                      topicId={topicId}
                      entry={data.number}
                      onChanged={(value) => applyChange({ conditionLatex: value })}
                      confirmDelete={deleting === 'condition'}
                      onDeleteSettled={() => setDeleting(null)}
                      named={theme.tablet}
                    />
                  </Panel>
                  <Panel style={!theme.tablet && part !== 'answer' ? styles.hidden : undefined} testID="latex-answer">
                    <LatexEditorBlock
                      key={`answer-${data.number.id}`}
                      kind="answer"
                      topicId={topicId}
                      entry={data.number}
                      onChanged={(value) => applyChange({ answerLatex: value })}
                      confirmDelete={deleting === 'answer'}
                      onDeleteSettled={() => setDeleting(null)}
                      secondary={theme.tablet}
                      named={theme.tablet}
                    />
                  </Panel>
                </Panels>
              </>
            ) : (
              <Panels testID="number-read">
                <Panel accessibilityLabel={m.content.number.condition}>
                  {hasLatex(data.number.conditionLatex) ? (
                    <MathContent value={data.number.conditionLatex ?? ''} testID="number-condition" />
                  ) : (
                    <Text variant="small" color="textMuted">
                      {v.noCondition}
                    </Text>
                  )}
                </Panel>
                <Panel>
                  <Text variant="sectionTitle" accessibilityRole="header">
                    {v.answer}
                  </Text>
                  {hasLatex(data.number.answerLatex) ? (
                    <MathContent value={data.number.answerLatex ?? ''} testID="number-answer" />
                  ) : (
                    <Text variant="small" color="textMuted">
                      {v.noAnswer}
                    </Text>
                  )}
                </Panel>
              </Panels>
            )}

            {theme.tablet ? null : toTopic}
          </>
        ) : failure ? (
          <LoadFailure query={detail} testID="number-error" />
        ) : (
          <LoadingState variant="cards" count={2} accessibilityLabel={m.common.a11y.loading} testID="number-loading" />
        )}
      </Screen>
      {/* Beside the screen, whose tree is another one in a narrow window: what is begun in them outlives a turn and a split. */}
      {isDeveloper ? (
        <NumberActionsSheet
          visible={actionsOpen}
          title={title}
          hasCondition={hasCondition}
          hasAnswer={hasAnswer}
          onClose={() => setActionsOpen(false)}
          onEditTopic={origin === 'editor' ? undefined : openEditor}
          onDelete={askDelete}
        />
      ) : null}
    </>
  );
}

const useStyles = makeStyles((t) => ({
  hidden: { display: 'none' },
  toTopic: { alignSelf: 'flex-start', minHeight: t.sizes.minTouch, flexDirection: 'row', alignItems: 'center', gap: t.space.xxs },
  pressed: { opacity: 0.6 },
}));

import { View } from 'react-native';

import type { StudentProgressTopicDto } from '@/api/types';
import { ShowMoreRow } from '@/components/show-more-row';
import { keepDashes } from '@/domain/keep-together';
import { format, useI18n } from '@/i18n';
import { Hint } from '@/providers';
import { makeStyles } from '@/theme';
import { ListCard, ListCardTitle, ListRow, StatusBar, Text, useRowInset } from '@/ui';

import { progressBarParts } from './home-model';

export type ProgressCardProps = {
  topics: readonly StudentProgressTopicDto[];
  /** How many numbers are counted in all the topics, the hidden ones too (`countedTotal`). */
  total: number;
  /** So many more are behind «Показать ещё {n}» (`shownTopics`). */
  hidden?: number;
  onShowAll?: () => void;
  /** A row was pressed: its numbers open in a sheet of the page (`useTopicSheet`). */
  onOpenTopic: (topicId: string) => void;
  testID?: string;
};

/**
 * «Мой прогресс» (site `components/student-progress-topics.tsx`): the title inside the card — without it bars with topics under
 * the homeworks were taken for one more homework (testers, 23.12.2026) — then one row per topic with a marked number: its
 * title, a thin bar of its statuses (a shape, not words) and «solved/total» on the right, its zero included. [MOBILE] Solved is
 * green and yellow together, as in a homework and on a lesson (the site counts green alone here): one mark moved one figure and
 * not the other. What the fractions count is the one word over their column, «засчитано»: «5/8» under the «решено 1» of the week card was
 * read as «решено 5» (nine of ten, round 7). Beside it stands how many that makes in all, «засчитано 10» (owner 02.01.2027, 102 · 7.16): of every topic, more
 * than the rows of a phone add up to. The bar still tells the two apart. The row opens
 * the topic's numbers in a sheet grouped by status (design §1 rule 5; the site unfolds the row in place). There is no legend: the status names are in the accessible names,
 * what the colours and the grey mean is the hint. On a phone a long list begins with a few topics, the red ones among them, and unfolds in place.
 */
export function ProgressCard({ topics, total, hidden = 0, onShowAll, onOpenTopic, testID }: ProgressCardProps) {
  const styles = useStyles();
  const { dict, m } = useI18n();
  const t = dict.studentHome.progress;
  const copy = m.student.home;
  // In a tablet panel the rows lie flat on its padding; on the page they bring the card's.
  const inset = useRowInset();
  const flat = inset === 0 ? styles.flat : null;

  return (
    <View testID={testID}>
      <ListCard>
        <ListCardTitle
          right={
            topics.length === 0 ? null : (
              // A bare word names the column for the eye: each row says it. With the figure it is news.
              <Text
                variant="small"
                color="textMuted"
                tabular
                accessibilityElementsHidden={total === 0}
                importantForAccessibility={total === 0 ? 'no' : 'auto'}
                testID={testID ? `${testID}-column` : undefined}
              >
                {total === 0 ? copy.progressColumn : format(copy.progressTotal, { n: total })}
              </Text>
            )
          }
          testID={testID ? `${testID}-title` : undefined}
        >
          {t.title}
        </ListCardTitle>
        {topics.length === 0 ? null : (
          <Hint>
            <Text variant="hint" color="textMuted" style={[styles.hint, flat]}>
              {keepDashes(copy.progressHint)}
            </Text>
          </Hint>
        )}
        {topics.length === 0 ? (
          <ListRow title={copy.progressEmpty} inset={inset} testID={testID ? `${testID}-empty` : undefined} />
        ) : (
          topics.map((topic, index) => {
            const { counts } = topic;
            const done = counts.green + counts.yellow;
            const bar = format(t.barAria, { green: counts.green, yellow: counts.yellow, red: counts.red, none: counts.none });
            return (
              <ListRow
                key={topic.id}
                title={topic.title}
                titleLines={2}
                subtitleNode={<StatusBar counts={progressBarParts(counts)} style={styles.bar} />}
                right={
                  <Text variant="small" color="textMuted" tabular numberOfLines={1} style={styles.count}>
                    {format(m.common.numbers.doneOf, { done, total: counts.total })}
                  </Text>
                }
                divider={index < topics.length - 1 || hidden > 0}
                inset={inset}
                onPress={() => onOpenTopic(topic.id)}
                accessibilityLabel={[
                  format(copy.progressSheetA11y, { topic: topic.title }),
                  format(copy.progressDone, { done, total: counts.total }),
                  bar,
                ].join('. ')}
                testID={testID ? `${testID}-topic-${topic.id}` : undefined}
              />
            );
          })
        )}
        {hidden > 0 && onShowAll ? (
          <View key="more" style={[styles.more, flat]}>
            <ShowMoreRow count={hidden} onPress={onShowAll} testID={testID ? `${testID}-more` : undefined} />
          </View>
        ) : null}
      </ListCard>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  bar: { marginTop: t.space.xxs },
  // One width for «1/8» and «4/40»: every bar ends at the same x.
  count: { minWidth: t.sizes.control.md, textAlign: 'right' },
  // The second line of the card, on the edge of its title and its rows.
  hint: { paddingHorizontal: t.space.card, paddingBottom: t.space.xxs },
  more: { paddingHorizontal: t.space.card },
  flat: { paddingHorizontal: 0 },
}));

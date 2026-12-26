import { View } from 'react-native';

import type { StudentProgressTopicDto } from '@/api/types';
import { format, useI18n } from '@/i18n';
import { Hint } from '@/providers';
import { makeStyles } from '@/theme';
import { ListCard, ListCardTitle, ListRow, StatusBar, Text, useRowInset } from '@/ui';

import { progressBarParts } from './home-model';

export type ProgressCardProps = {
  topics: readonly StudentProgressTopicDto[];
  /** A row was pressed: its numbers open in a sheet of the page (`useTopicSheet`). */
  onOpenTopic: (topicId: string) => void;
  testID?: string;
};

/**
 * «Мой прогресс» (site `components/student-progress-topics.tsx`): the title inside the card — without it bars with topics under
 * the homeworks were taken for one more homework (testers, 23.12.2026) — then one row per topic with a marked number: its
 * title, a thin bar of its statuses (a shape, not words) and «solved/total» on the right, its zero included. [MOBILE] Solved is
 * green and yellow together, as in a homework and on a lesson (the site counts green alone here): one mark moved one figure and
 * not the other. The bar still tells the two apart. The row opens
 * the topic's numbers in a sheet grouped by status (design §1 rule 5; the site unfolds the row in place). There is no legend: the status names are in the accessible names.
 */
export function ProgressCard({ topics, onOpenTopic, testID }: ProgressCardProps) {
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
        <ListCardTitle testID={testID ? `${testID}-title` : undefined}>{t.title}</ListCardTitle>
        <Hint>
          <Text variant="hint" color="textMuted" style={[styles.hint, flat]}>
            {topics.length === 0 ? t.empty : t.hint}
          </Text>
        </Hint>
        {topics.length === 0 ? (
          <ListRow title={copy.progressEmpty} inset={inset} testID={testID ? `${testID}-empty` : undefined} />
        ) : (
          topics.map((topic, index) => {
            const { counts } = topic;
            const bar = format(t.barAria, { green: counts.green, yellow: counts.yellow, red: counts.red, none: counts.none });
            return (
              <ListRow
                key={topic.id}
                title={topic.title}
                titleLines={2}
                subtitleNode={<StatusBar counts={progressBarParts(counts)} style={styles.bar} />}
                right={
                  <Text variant="small" color="textMuted" tabular numberOfLines={1} style={styles.count}>
                    {format(m.common.numbers.doneOf, { done: counts.green + counts.yellow, total: counts.total })}
                  </Text>
                }
                divider={index < topics.length - 1}
                inset={inset}
                onPress={() => onOpenTopic(topic.id)}
                accessibilityLabel={[
                  format(copy.progressSheetA11y, { topic: topic.title }),
                  bar,
                ].join('. ')}
                testID={testID ? `${testID}-topic-${topic.id}` : undefined}
              />
            );
          })
        )}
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
  flat: { paddingHorizontal: 0 },
}));

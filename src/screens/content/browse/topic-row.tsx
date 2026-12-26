import type { Ref } from 'react';
import { View, type ViewInstance } from 'react-native';

import type { TopicListItem } from '@/api/types';
import { format, useI18n } from '@/i18n';
import { ListRow } from '@/ui';

import { topicFacts } from './topic-facts';

export type TopicRowProps = {
  topic: TopicListItem;
  onOpen: (topic: TopicListItem) => void;
  /** Tablet: the topic shown in the panel next to the list. */
  selected?: boolean;
  /** Hairline under the row; off on the last one. */
  divider?: boolean;
  /** Of the row the page scrolls to (`useChosenRow`). */
  rowRef?: Ref<ViewInstance>;
};

/**
 * Row of the topics list (docs/spec/07-developer-content.md §1.1 item 4; layout:
 * docs/design/glass-over-paper.md §1a): the title and, on the right, how many numbers the topic has — a
 * bare figure; a topic without numbers says so under the title instead of a zero. «24 номера · 3 ученика решали» is
 * spoken, not shown. The whole row opens the topic; editing and deleting live on the topic's own screens.
 */
export function TopicRow({ topic, onOpen, selected = false, divider = true, rowRef }: TopicRowProps) {
  const { dict, m, locale } = useI18n();
  const facts = topicFacts(topic, dict, locale);

  return (
    <View ref={rowRef} collapsable={false}>
      <ListRow
        title={topic.title}
        titleLines={2}
        subtitle={facts.caption}
        meta={facts.count}
        selected={selected}
        divider={divider}
        onPress={() => onOpen(topic)}
        accessibilityLabel={`${format(m.content.list.openA11y, { title: topic.title })}. ${facts.spoken}`}
        testID={`topic-card-${topic.id}`}
      />
    </View>
  );
}

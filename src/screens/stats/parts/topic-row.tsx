import { ListRow, Text } from '@/ui';

import type { TopicRowView } from '../logic';

export type TopicRowProps = {
  view: TopicRowView;
  divider: boolean;
  inset?: number;
  onPress: (topicId: string) => void;
};

/**
 * A topic somebody worked on: its title, «Застряли: N» in red only when there is somebody to help, and how many students
 * are on it now. The other figures of the site's table are spoken and stand on the page the row opens.
 */
export function TopicRow({ view, divider, inset, onPress }: TopicRowProps) {
  return (
    <ListRow
      title={view.title}
      titleLines={2}
      subtitle={view.stuck ?? undefined}
      subtitleTone="attention"
      right={
        <Text variant="bodyStrong" color={view.current === '—' ? 'textMuted' : 'textStrong'} tabular>
          {view.current}
        </Text>
      }
      onPress={() => onPress(view.id)}
      divider={divider}
      inset={inset}
      accessibilityLabel={view.accessibilityLabel}
      testID={`stats-topic-${view.id}`}
    />
  );
}

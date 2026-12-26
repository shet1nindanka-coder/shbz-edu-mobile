import type { RefObject } from 'react';
import { View, type ScrollViewInstance } from 'react-native';

import { makeStyles } from '@/theme';
import { Panel, Text } from '@/ui';

import { useHomeworkParts, type HomeworkPartsStore } from './homework-parts';

export type HomeworkPanelProps = {
  assignmentId: string;
  parts: HomeworkPartsStore;
  scrollRef: RefObject<ScrollViewInstance | null>;
};

/** One homework in the right panel of a tablet, beside the list; the only one there is takes the whole width. */
export function HomeworkPanel({ assignmentId, parts: store, scrollRef }: HomeworkPanelProps) {
  const styles = useStyles();
  const parts = useHomeworkParts(store, assignmentId);
  if (!parts) return null;
  const { title, subtitle, action, body, footer } = parts;
  return (
    <Panel
      weight={3}
      scrollRef={scrollRef}
      footer={footer}
      header={
        <View style={styles.head}>
          <View style={styles.title}>
            <Text variant="sectionTitle" accessibilityRole="header" numberOfLines={4}>
              {title}
            </Text>
            {subtitle ? (
              <Text variant="small" color="textMuted">
                {subtitle}
              </Text>
            ) : null}
          </View>
          {action ? <View style={styles.action}>{action}</View> : null}
        </View>
      }
      testID="homeworks-detail"
    >
      {body}
    </Panel>
  );
}

const useStyles = makeStyles((t) => ({
  // The title stands level with the first title of the list beside it, not in the middle of the higher buttons: they reach
  // into the padding of the panel. The height is theirs from the start, so the content does not move when they come.
  head: { minHeight: t.sizes.minTouch - t.space.sm, flexDirection: 'row', alignItems: 'flex-start', gap: t.space.md },
  action: { marginTop: -t.space.sm },
  title: { flex: 1, minWidth: 0 },
}));

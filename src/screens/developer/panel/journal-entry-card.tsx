import { View } from 'react-native';

import type { JournalEntry } from '@/api/types';
import { formatInZone } from '@/domain/dates';
import { useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { Chip, ListRow, Text } from '@/ui';

import { costText, entryActor, entrySubline } from './journal-logic';

export type JournalEntryCardProps = {
  entry: JournalEntry;
  /** Hairline under the row; off on the last row of a day. */
  divider: boolean;
  /** Tablet: this entry is shown in the panel next to the list. */
  selected?: boolean;
  onOpen: (entry: JournalEntry) => void;
};

/**
 * One row of the journal feed (91-sync-developer C7; the site's `JournalEntry`, after GitHub's audit log):
 * the phrase «кто → что», «над чем» and the start of the error under it, the time (device zone) and the
 * cost on the right, a red «ошибка» mark on a failed entry. No avatar (owner decision 08.12.2026). The row
 * opens every field of the entry — the site's expanded `<details>`.
 */
export function JournalEntryCard({ entry, divider, selected, onOpen }: JournalEntryCardProps) {
  const styles = useStyles();
  const { dict, locale, zone } = useI18n();
  const t = dict.planner.journal;
  const failed = entry.outcome === 'failed';
  const action = entry.actionLabel ?? entry.action;
  const actor = entryActor(entry, t);
  const subline = entrySubline(entry);
  const time = formatInZone(entry.createdAt, 'time', locale, zone) ?? '';
  const cost = costText(entry.costRub, locale);
  const category = t.categories[entry.category];

  return (
    <ListRow
      title={`${actor} · ${action}`}
      titleLines={2}
      subtitle={subline || undefined}
      subtitleLines={2}
      right={
        <View style={styles.side}>
          <Text variant="small" color="textMuted" tabular>
            {time}
          </Text>
          {cost ? (
            <Text variant="small" color="textMuted" tabular>
              {cost}
            </Text>
          ) : null}
          {failed ? <Chip label={t.failed} tone="red" /> : null}
        </View>
      }
      divider={divider}
      selected={selected}
      onPress={() => onOpen(entry)}
      // One element for screen readers: everything the eye reads in it.
      accessibilityLabel={[actor, action, category, failed ? t.failed : null, subline || null, time, cost].filter(Boolean).join('. ')}
      testID={`journal-entry-${entry.id}-open`}
    />
  );
}

const useStyles = makeStyles((t) => ({
  side: { alignItems: 'flex-end', gap: t.space.xxxs, flexShrink: 0 },
}));

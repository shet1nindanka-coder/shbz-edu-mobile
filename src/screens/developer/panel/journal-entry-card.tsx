import type { JournalEntry } from '@/api/types';
import { formatInZone } from '@/domain/dates';
import { useI18n } from '@/i18n';
import { ListRow } from '@/ui';

import { costText, entryActor, entrySectionLabel, entrySubline } from './journal-logic';

export type JournalEntryCardProps = {
  entry: JournalEntry;
  /** Hairline under the row; off on the last row of a day. */
  divider: boolean;
  /** Tablet: this entry is shown in the panel next to the list. */
  selected?: boolean;
  onOpen: (entry: JournalEntry) => void;
};

/**
 * One row of the journal feed (91-sync-developer C7, 93-sync-developer C3; the site's `JournalEntry`, after
 * GitHub's audit log): the phrase «кто → что», «над чем» (`journalSubline`, without a summary that only repeats
 * the action) and the start of the error under it, the time (device zone) on the right. A row carries one
 * caption and one element on the right (docs/design/glass-over-paper.md §1 rule 2): a failed entry draws its
 * caption in red instead of the site's «ошибка» tag (the site colours the error text the same way), and the
 * cost and the section tag are spoken and stand in the entry's detail. No avatar (owner decision 08.12.2026).
 * The row opens every field of the entry — the site's expanded `<details>`.
 */
export function JournalEntryCard({ entry, divider, selected, onOpen }: JournalEntryCardProps) {
  const { dict, locale, zone } = useI18n();
  const t = dict.planner.journal;
  const failed = entry.outcome === 'failed';
  const action = entry.actionLabel ?? entry.action;
  const actor = entryActor(entry, t);
  const subline = entrySubline(entry);
  const time = formatInZone(entry.createdAt, 'time', locale, zone) ?? '';
  const cost = costText(entry.costRub, locale);
  const section = entrySectionLabel(entry, t);

  return (
    <ListRow
      title={`${actor} · ${action}`}
      titleLines={2}
      // A failure without an error text or an object still shows that it failed.
      subtitle={subline || (failed ? t.failed : undefined)}
      subtitleLines={2}
      subtitleTone={failed ? 'attention' : 'muted'}
      meta={time}
      divider={divider}
      selected={selected}
      onPress={() => onOpen(entry)}
      // One element for screen readers: everything the eye reads in it, and what the row leaves to the detail.
      accessibilityLabel={[actor, action, section, failed ? t.failed : null, subline || null, time, cost].filter(Boolean).join('. ')}
      testID={`journal-entry-${entry.id}-open`}
    />
  );
}

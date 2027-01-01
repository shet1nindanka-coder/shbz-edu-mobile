import type { JournalEntry } from '@/api/types';
import { keepEnd } from '@/domain/keep-together';
import { useI18n } from '@/i18n';
import { ListRow, Text } from '@/ui';

import { costText, editedNumbers, entryActor, entryRowLine, entrySectionLabel, entrySubline, journalMoment, momentLines } from './journal-logic';

export type JournalEntryCardProps = {
  entry: JournalEntry;
  /** The moment «сегодня» and «вчера» are counted from (epoch ms). */
  now: number;
  /** Hairline under the row; off on the last one of the feed. */
  divider: boolean;
  /** Tablet: this entry is shown in the panel next to the list. */
  selected?: boolean;
  /** The feed of one person («Только этот человек»): his name is on the chip over it. */
  onlyActor?: boolean;
  onOpen: (entry: JournalEntry) => void;
};

/**
 * One row of the journal feed (91-sync-developer C7, 93-sync-developer C3, 97-sync-developer §2.4; the site's
 * `JournalEntry`, after GitHub's audit log): the phrase «кто → что», «над чем» (`journalSubline`, without a summary that
 * only repeats the action; of a mark — whether it has changed, `entryRowLine`) and the start of the error under it, the moment on the right — the feed has no days between
 * its rows, so the day stands at the time, as in a mailbox: «16:37», «вчера, 15:30», «чт, 24 дек., 11:20» (device zone). A row carries one
 * caption and one element on the right (docs/design/glass-over-paper.md §1 rule 2): a failed entry draws its
 * caption in red instead of the site's «ошибка» tag (the site colours the error text the same way), and the
 * cost and the section tag are spoken and stand in the entry's detail. No avatar (owner decision 08.12.2026).
 * The row opens every field of the entry — the site's expanded `<details>`.
 */
export function JournalEntryCard({ entry, now, divider, selected, onlyActor = false, onOpen }: JournalEntryCardProps) {
  const { dict, m, locale, zone } = useI18n();
  const t = dict.planner.journal;
  const failed = entry.outcome === 'failed';
  const action = entry.actionLabel ?? entry.action;
  const actor = entryActor(entry, t);
  const subline = entrySubline(entry, m.developer, dict.common.numberSign);
  const moment = journalMoment(entry.createdAt, now, locale, dict.planner.common.days, zone);
  const edited = editedNumbers(entry, m.teacher.aiEditScript);
  const cost = costText(entry.costRub, locale);
  const section = entrySectionLabel(entry, t);

  return (
    <ListRow
      title={onlyActor ? action : keepEnd(`${actor} · ${action}`)}
      // «вчера, 15:30» at the right is wider than a bare time: «Разработчик ШБЗ · Панель: проверка доступности» takes three
      // lines on a narrow phone, and a title is never cut.
      titleLines={3}
      // A failure without an error text or an object still shows that it failed.
      subtitle={entryRowLine(entry, m, dict) || (failed ? t.failed : undefined)}
      // What to do about a failure ends its line («… пополните счёт»): on a small phone it takes a third.
      subtitleLines={failed ? 3 : 2}
      subtitleTone={failed ? 'attention' : 'muted'}
      right={
        <Text variant="small" color="textMuted" tabular align="right">
          {momentLines(moment)}
        </Text>
      }
      divider={divider}
      selected={selected}
      onPress={() => onOpen(entry)}
      // One element for screen readers: everything the eye reads in it, and what the row leaves to the detail.
      accessibilityLabel={[actor, action, section, failed ? t.failed : null, subline || null, edited, moment, cost].filter(Boolean).join('. ')}
      testID={`journal-entry-${entry.id}-open`}
    />
  );
}

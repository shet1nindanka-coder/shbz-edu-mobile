import { FlashList, type FlashListRef } from '@shopify/flash-list';
import { useQuery } from '@tanstack/react-query';
import { useMemo, useState, type ReactNode, type Ref } from 'react';
import { View, useWindowDimensions } from 'react-native';

import { qk, useApi } from '@/api';
import { DisclosureRow } from '@/components/disclosure-row';
import { NumberSelectCard } from '@/components/number-select-card';
import { format, useI18n } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';
import { EmptyState, Select, Text, useOnSheet, widthForText } from '@/ui';

import {
  countSelectedInTopic,
  isNumberLocked,
  numberFootnote,
  pickerRows,
  pickerStatement,
  topicOptionLabel,
  topicStatementsOf,
  type PickerNumber,
  type PickerRow,
  type PickerTopic,
} from './logic';
import { TopicConditionsNotice } from './topic-conditions-notice';

/** From here on half of a tablet's form has room for a topic, its numbers and the picked ones in one line. */
const ROOMY_MIN_WINDOW = 1000;

export type LessonNumberPickerProps = {
  topics: readonly PickerTopic[];
  /** The topic to begin with — the lesson's own; the first of the list when it is not there or not given. */
  initialTopicId?: string | null;
  /** Selected `homeworkNumberId`s, across all topics, in the order they were picked. */
  selectedIds: readonly string[];
  onToggle: (numberId: string) => void;
  /** Nodes above the topic select (the screen's banners) — part of the list, so they scroll with it. */
  header?: ReactNode;
  /**
   * `list` (default): the picker owns a FlashList that fills its parent — a `Screen` with `scroll={false}`
   * and `padded={false}`; the list keeps the screen's gutter. `inline`: a plain grid inside the parent's own
   * scroll view (a `BottomSheet`), no inset of its own.
   */
  layout?: 'list' | 'inline';
  /** The list of `layout="list"`: a form that is its header scrolls a part of itself into view through it. */
  listRef?: Ref<FlashListRef<PickerRow>>;
  /** Cards cannot be toggled now (a request is in flight). */
  disabled?: boolean;
  /**
   * How many more numbers fit into the set (at most 40 in a part, owner 18.12.2026). At 0 the cards that are not
   * picked are locked and dimmed; a picked one can always be taken out. The caller says the limit in words.
   */
  remaining?: number;
  /** Prefix of every test id: `-topic`, `-list`, `-empty`, `-number-{N}`, `-counted-toggle`, `-all-counted`, `-conditions-error`. */
  testID: string;
};

/**
 * The one number picker of the platform (the site's `LessonNumberPicker`; owner 17.12.2026: «выбор номеров —
 * сеткой карточек с условиями везде»; 94 R18): a topic select whose options say how many numbers each topic
 * has and how many are picked, and the grid of `NumberSelectCard`s of the chosen topic — number, the
 * student's status (none for the bank), the statement (a skeleton while it loads), the footnote «Уже был на
 * занятии» / «уже в ДЗ до …». The selection survives a topic change. Statements come with the first topic;
 * the others are read once, when chosen; a failed read is said above the grid with «Повторить», and the cards
 * stay selectable without them. For a homework the numbers that already count as done come last, folded (`pickerRows`).
 * Used by the lesson composer, the lesson board's «+ Добавить номер» and the student card's «Занятия».
 */
export function LessonNumberPicker({ topics, initialTopicId, selectedIds, onToggle, header, layout = 'list', listRef, disabled = false, remaining, testID }: LessonNumberPickerProps) {
  const styles = useStyles();
  const theme = useTheme();
  const window = useWindowDimensions();
  const onSheet = useOnSheet();
  const api = useApi();
  const { dict, m, locale, zone } = useI18n();
  const t = dict.planner.lessonCompose;
  const [topicId, setTopicId] = useState<string | null>(initialTopicId ?? topics[0]?.id ?? null);
  const topic = topics.find((entry) => entry.id === topicId) ?? topics[0] ?? null;
  // The shown topic is pinned (#318, #413): a bank refetch that reorders the topics keeps it, and once it is
  // gone the fallback becomes the pinned one, so a later reorder does not move the sheet to yet another topic.
  // Adjusted while rendering (React's «state from the previous render» pattern), not in an effect: the sheet
  // never paints the unpinned topic.
  if (topic !== null && topic.id !== topicId) setTopicId(topic.id);
  // The numbers of a homework that already count as done, folded anew with every topic.
  const [countedOpen, setCountedOpen] = useState(false);

  const needsStatements = topic !== null && !topic.conditionsLoaded;
  const statements = useQuery({
    queryKey: qk('content', 'getTopicConditions', topic?.id ?? ''),
    queryFn: () => api.content.getTopicConditions(topic?.id ?? ''),
    enabled: needsStatements,
    // The numbers can be picked without the statements: one try, then «Повторить» above the grid.
    retry: false,
  });
  // «Производная и исследование функций · 6 номеров · выбрано 2» needs about 460 points: a phone, a half of an upright iPad
  // and a sheet have less, and would cut the count that has just changed. The footer of the screen says it too.
  const roomy = theme.tablet && (layout === 'list' || (!onSheet && window.width >= widthForText(ROOMY_MIN_WINDOW, window.fontScale)));
  const { failed, fetched } = topicStatementsOf(statements, topic?.numbers.length ?? 0);

  const selected = useMemo(() => new Set(selectedIds), [selectedIds]);
  const topicOptions = useMemo(
    () =>
      topics.map((entry) => ({
        value: entry.id,
        label: topicOptionLabel(entry, countSelectedInTopic(entry, selected), t, locale),
        shortLabel: roomy ? undefined : entry.title,
      })),
    [topics, selected, t, locale, roomy],
  );

  const select = (
    <Select
      accessibilityLabel={dict.planner.common.topic}
      sheetTitle={dict.planner.common.topic}
      options={topicOptions}
      value={topic?.id ?? null}
      onChange={(next) => {
        setTopicId(next);
        setCountedOpen(false);
      }}
      placeholder={dict.planner.common.topic}
      closeLabel={m.common.actions.close}
      testID={`${testID}-topic`}
    />
  );

  const statementsNotice =
    needsStatements && failed ? (
      <TopicConditionsNotice onRetry={() => void statements.refetch()} retrying={statements.isFetching} testID={`${testID}-conditions-error`} />
    ) : null;

  const card = (number: PickerNumber) =>
    topic ? (
      <NumberSelectCard
        number={number.number}
        status={number.status}
        selected={selected.has(number.id)}
        conditionLatex={pickerStatement(topic, number, fetched)}
        conditionUnread={needsStatements && failed}
        footnote={numberFootnote(number, t, locale, zone)}
        disabled={isNumberLocked({ selected: selected.has(number.id), disabled, remaining, blocked: Boolean(number.blockedReason) })}
        // «Inline» is a form in a tablet's panel; on its own the list lies on the page or on a sheet.
        soft={layout === 'inline'}
        onToggle={() => onToggle(number.id)}
        testID={`${testID}-number-${number.number}`}
      />
    ) : null;
  const empty = <EmptyState title={dict.topics.viewNumbers.emptyTitle} testID={`${testID}-empty`} />;
  const rows = pickerRows(topic?.numbers ?? [], selected, countedOpen);
  const line = (row: PickerRow) => {
    switch (row.kind) {
      case 'number':
        return card(row.number);
      case 'allCounted':
        return (
          <Text variant="small" color="textMuted" testID={`${testID}-all-counted`}>
            {m.common.numbers.allCounted}
          </Text>
        );
      case 'countedToggle':
        return (
          <DisclosureRow
            label={format(m.common.numbers.counted, { n: row.count })}
            expanded={row.open}
            onToggle={() => setCountedOpen(!row.open)}
            testID={`${testID}-counted-toggle`}
          />
        );
    }
  };

  if (layout === 'inline') {
    return (
      <View style={styles.inline} testID={`${testID}-list`}>
        {header}
        {topics.length > 0 ? select : null}
        {statementsNotice}
        {rows.length === 0 ? empty : rows.map((row) => <View key={row.key}>{line(row)}</View>)}
      </View>
    );
  }

  const columns = theme.tablet ? 2 : 1;
  return (
    <FlashList
      ref={listRef}
      // A new column count is a new layout: remount instead of reflowing the recycled cells.
      key={columns}
      data={rows}
      numColumns={columns}
      keyExtractor={(row) => row.key}
      getItemType={(row) => row.kind}
      // A line between the two parts takes the whole width.
      overrideItemLayout={(layout, row) => {
        if (row.kind !== 'number') layout.span = columns;
      }}
      renderItem={({ item }) => <View style={styles.item}>{line(item)}</View>}
      // The selection and the lazily read statements live outside the rows.
      extraData={[selected, fetched, failed, topic?.id, disabled, remaining !== undefined && remaining <= 0]}
      ListHeaderComponent={
        <View style={styles.header}>
          {header}
          {topics.length > 0 ? select : null}
          {statementsNotice}
        </View>
      }
      ListEmptyComponent={empty}
      contentContainerStyle={styles.listContent}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      testID={`${testID}-list`}
    />
  );
}

const useStyles = makeStyles((t) => ({
  inline: { gap: t.space.block },
  // Half of the gap between two columns sits on each side of a cell, so the list is inset by the rest.
  listContent: { paddingHorizontal: t.space.gutter - t.space.xxs, paddingBottom: t.space.lg },
  header: { gap: t.space.block, paddingBottom: t.space.block, paddingHorizontal: t.space.xxs },
  item: { flex: 1, paddingBottom: t.space.block, paddingHorizontal: t.space.xxs },
}));

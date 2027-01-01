import { FlashList, type FlashListRef } from '@shopify/flash-list';
import { useQuery } from '@tanstack/react-query';
import { useMemo, useState, type ReactNode, type Ref } from 'react';
import { View, useWindowDimensions } from 'react-native';

import { qk, useApi } from '@/api';
import { DisclosureRow } from '@/components/disclosure-row';
import { NumberSelectCard } from '@/components/number-select-card';
import { FOLDED_LIST_STEP } from '@/domain/folded-list';
import { format, useI18n } from '@/i18n';
import { WIDE_TABLET_MIN_WIDTH, makeStyles, useTheme } from '@/theme';
import { Button, EmptyState, LoadingState, Select, Text, useOnSheet, widthForText } from '@/ui';

import {
  countSelectedInTopic,
  hasNoneFree,
  isNumberLocked,
  numberFootnote,
  pickerRows,
  pickerStatement,
  topicOptionLabel,
  topicStatementsOf,
  type PickerNumber,
  type PickerPart,
  type PickerRow,
  type PickerTopic,
  type PickerView,
} from './logic';
import { NumberNotFound } from './number-not-found';
import { TopicConditionsNotice } from './topic-conditions-notice';
import { TopicTools } from './topic-tools';
import { useTopicFilter } from './use-topic-filter';

/** Which folds are open and how many cards are drawn, of one topic and one filter: another of either begins anew. */
type OpenView = { of: string; open: PickerView['open']; show: Record<PickerPart, number> };
/** The body of a sheet between its title and its buttons, as a share of the window. */
const HELD_SHARE = 0.6;
const KEEPS_NOTHING = { disabled: true } as const;
const FIRST_PORTIONS: Record<PickerPart, number> = { free: FOLDED_LIST_STEP, given: FOLDED_LIST_STEP, counted: FOLDED_LIST_STEP };

export type LessonNumberPickerProps = {
  topics: readonly PickerTopic[];
  /** The topic to begin with — the lesson's own; the first of the list when it is not there or not given. */
  initialTopicId?: string | null;
  /**
   * What decides the topic to begin with and the folds is still on its way (`StudentNumberFacts.settled`): the cards are a skeleton until then, or the
   * topic would change under the finger. The header stays.
   */
  loading?: boolean;
  /** Selected `homeworkNumberId`s, across all topics, in the order they were picked. */
  selectedIds: readonly string[];
  onToggle: (numberId: string) => void;
  /** The numbers the set has already, which `topics` leave out: a typed one of them is «уже добавлен», not «нет». */
  taken?: readonly string[];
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
  /**
   * Prefix of every test id: `-topic`, `-levels`, `-search`, `-not-found`, `-list`, `-empty`, `-loading`, `-number-{N}`, `-given-toggle`, `-counted-toggle`,
   * `-all-counted`, `-none-free`, `-more-{part}`, `-conditions-error`.
   */
  testID: string;
};

/**
 * The one number picker of the platform (the site's `LessonNumberPicker`; owner 17.12.2026: «выбор номеров —
 * сеткой карточек с условиями везде»; 94 R18): a topic select whose options say how many numbers each topic
 * has and how many are picked, and the grid of `NumberSelectCard`s of the chosen topic — number, the
 * student's status (none for the bank), the statement (a skeleton while it loads), the footnote «Уже был на
 * занятии» / «уже в ДЗ до …». The selection survives a topic change. Statements come with the first topic;
 * the others are read once, when chosen; a failed read is said above the grid with «Повторить», and the cards
 * stay selectable without them. What the student has been given already and what counts as done come last, folded (`pickerRows`); where nothing else is left a line says so and
 * the first fold is open (`hasNoneFree`). Under the select a
 * level and a known number narrow the cards (`TopicTools`). «Inline» draws a topic of a hundred numbers in portions of 30: all its statements at
 * once took seconds (round 9); the list recycles its cards.
 * Used by the lesson composer, the lesson board's «+ Добавить номер» and the student card's «Занятия».
 */
export function LessonNumberPicker({ topics, initialTopicId, loading = false, selectedIds, onToggle, taken, header, layout = 'list', listRef, disabled = false, remaining, testID }: LessonNumberPickerProps) {
  const styles = useStyles();
  const theme = useTheme();
  const window = useWindowDimensions();
  const onSheet = useOnSheet();
  const api = useApi();
  const { dict, m, locale, zone } = useI18n();
  const t = dict.planner.lessonCompose;
  const [topicId, setTopicId] = useState<string | null>(loading ? null : (initialTopicId ?? topics[0]?.id ?? null));
  const topic = loading ? null : (topics.find((entry) => entry.id === (topicId ?? initialTopicId)) ?? topics[0] ?? null);
  // The shown topic is pinned (#318, #413): a bank refetch that reorders the topics keeps it, and once it is
  // gone the fallback becomes the pinned one, so a later reorder does not move the sheet to yet another topic.
  // Adjusted while rendering (React's «state from the previous render» pattern), not in an effect: the sheet
  // never paints the unpinned topic.
  if (topic !== null && topic.id !== topicId) setTopicId(topic.id);
  const filter = useTopicFilter<PickerNumber>(topics, topic, setTopicId);
  const narrowed = filter.searching || filter.filter.level !== null;
  // Folded anew with every topic, level and number that is looked for; what a search has found is shown, whatever fold it stands in, and so is what he
  // has already when there is nothing else.
  const viewOf = `${topic?.id ?? ''}|${filter.filter.level ?? ''}|${filter.searching ? filter.filter.digits : ''}`;
  const fresh: OpenView = { of: viewOf, open: { given: filter.searching || hasNoneFree(filter.shown), counted: filter.searching }, show: FIRST_PORTIONS };
  const [kept, setKept] = useState<OpenView>(fresh);
  const shown = kept.of === viewOf ? kept : fresh;
  /** Of the inline grid without a level and a number: see `held`. */
  const [wholeHeight, setWholeHeight] = useState(0);

  const needsStatements = topic !== null && !topic.conditionsLoaded;
  const statements = useQuery({
    queryKey: qk('content', 'getTopicConditions', topic?.id ?? ''),
    queryFn: () => api.content.getTopicConditions(topic?.id ?? ''),
    enabled: needsStatements,
    // The numbers can be picked without the statements: one try, then «Повторить» above the grid.
    retry: false,
  });
  // «Производная и исследование функций · 6 номеров · выбрано 2» needs about 460 points: the half of a wide tablet's form has them, a phone, a half
  // of an upright iPad and a sheet have less, and would cut the count that has just changed. The footer of the screen says it too.
  const roomy = theme.tablet && (layout === 'list' || (!onSheet && window.width >= widthForText(WIDE_TABLET_MIN_WIDTH, window.fontScale)));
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
        filter.reset();
      }}
      placeholder={dict.planner.common.topic}
      search={{ placeholder: m.common.actions.findTopic, clearLabel: dict.students.scope.reset, nothing: m.common.nothingFound }}
      closeLabel={m.common.actions.close}
      testID={`${testID}-topic`}
    />
  );

  const head =
    topics.length > 0 && !loading ? (
      <>
        {select}
        {(topic?.numbers.length ?? 0) > 0 || filter.missing ? <TopicTools numbers={topic?.numbers ?? []} {...filter.tools} testID={testID} /> : null}
      </>
    ) : null;

  const statementsNotice =
    needsStatements && failed ? (
      <TopicConditionsNotice onRetry={() => void statements.refetch()} retrying={statements.isFetching} testID={`${testID}-conditions-error`} />
    ) : null;

  // Of the topic, not of its third level.
  const noneFree =
    topic !== null && !narrowed && hasNoneFree(topic.numbers) ? (
      <Text variant="small" color="textMuted" testID={`${testID}-none-free`}>
        {m.common.numbers.noneFree}
      </Text>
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
  const empty = loading ? (
    <LoadingState variant="cards" count={2} accessibilityLabel={m.common.a11y.loading} testID={`${testID}-loading`} />
  ) : filter.missing ? (
    <NumberNotFound digits={filter.missing} taken={taken} onReset={filter.reset} testID={`${testID}-not-found`} />
  ) : (
    <EmptyState title={dict.topics.viewNumbers.emptyTitle} testID={`${testID}-empty`} />
  );
  const rows = pickerRows(filter.shown, selected, { open: shown.open, show: layout === 'inline' ? shown.show : undefined })
    // «Все номера темы уже засчитаны» is of the topic, not of its third level.
    .filter((row) => row.kind !== 'allCounted' || !narrowed);
  const toggleFold = (fold: 'given' | 'counted') => setKept({ ...shown, open: { ...shown.open, [fold]: !shown.open[fold] } });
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
      case 'givenToggle':
        return (
          <DisclosureRow label={format(m.common.numbers.given, { n: row.count })} expanded={row.open} onToggle={() => toggleFold('given')} testID={`${testID}-given-toggle`} />
        );
      case 'countedToggle':
        return (
          <DisclosureRow
            label={format(m.common.numbers.counted, { n: row.count })}
            expanded={row.open}
            onToggle={() => toggleFold('counted')}
            testID={`${testID}-counted-toggle`}
          />
        );
      case 'more':
        return (
          <Button
            label={m.common.actions.showMore}
            variant="outline"
            onPress={() => setKept({ ...shown, show: { ...shown.show, [row.part]: row.next } })}
            testID={`${testID}-more-${row.part}`}
            style={styles.more}
          />
        );
    }
  };

  if (layout === 'inline') {
    // A sheet is as high as its content: with one card left it went down with the field that was being typed in. About its body is held.
    const held = narrowed ? Math.min(wholeHeight, Math.round(window.height * HELD_SHARE)) : undefined;
    return (
      <View
        onLayout={(event) => {
          if (!narrowed) setWholeHeight(Math.round(event.nativeEvent.layout.height));
        }}
        style={[styles.inline, { minHeight: held }]}
        testID={`${testID}-list`}
      >
        {header}
        {head}
        {statementsNotice}
        {noneFree}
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
      // By default the list keeps its first visible card in place when the cards change: the ✕ of a typed number carried the page down to where that
      // card stands among a hundred, and the field was gone (Анна, round 9).
      maintainVisibleContentPosition={KEEPS_NOTHING}
      // The selection and the lazily read statements live outside the rows.
      extraData={[selected, fetched, failed, topic?.id, disabled, remaining !== undefined && remaining <= 0]}
      ListHeaderComponent={
        <View style={styles.header}>
          {header}
          {head}
          {statementsNotice}
          {noneFree}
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
  more: { alignSelf: 'center' },
  // Half of the gap between two columns sits on each side of a cell, so the list is inset by the rest.
  listContent: { paddingHorizontal: t.space.gutter - t.space.xxs, paddingBottom: t.space.lg },
  header: { gap: t.space.block, paddingBottom: t.space.block, paddingHorizontal: t.space.xxs },
  item: { flex: 1, paddingBottom: t.space.block, paddingHorizontal: t.space.xxs },
}));

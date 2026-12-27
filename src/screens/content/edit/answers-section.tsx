import { useRef } from 'react';
import { View } from 'react-native';

import type { TopicNumber } from '@/api/types';
import { keepTimes, keepTogether } from '@/domain/keep-together';
import { format, useI18n } from '@/i18n';
import { useNumberDrafts } from '@/services/number-drafts';
import { makeStyles } from '@/theme';
import { Button, EmptyState, IconButton, ListRow, Select, Text } from '@/ui';

import { clampPage, numberRowView, pageCountOf, pageRange, pageSlice, type NumberTextState } from './topic-edit';

export type AnswersSectionProps = {
  topicId: string;
  numbers: readonly TopicNumber[];
  /** 1-based page of the list; the screen keeps it while other sections are shown. */
  page: number;
  onPageChange: (page: number) => void;
  /** The number the screen was opened for (the site's `?number=N`): its row is filled. */
  highlightedId?: string;
  /** Vertical offset of the highlighted row inside this section, once it is laid out (the screen scrolls to it). */
  onHighlightLayout?: (y: number) => void;
  /** «Добавить номер»: a number is typed in the field «Номера» of the topic, saved with it, and comes to this list. */
  onAddNumber: () => void;
  /** Opens the single-number editor. */
  onOpenNumber: (number: TopicNumber) => void;
};

/**
 * «Условия и ответы к заданиям» (site: `TopicAnswerManager`, docs/spec/07-developer-content.md §1.3.2 and
 * its phone mapping, 97-sync-developer §2.7; text: docs/design/glass-over-paper.md §1a): the topic's numbers ten per page.
 * A row is the number and two dots on the right — the statement, the answer: filled when saved, hollow when not there, yellow
 * when a typed text is not saved yet. Words appear only where something is missing («Без ответа») or waits («Условие не
 * сохранено», yellow — the one place besides the urgent deadline, 98 R11); what the dots mean is spoken. A row opens the
 * single-number editor (`content.number`) instead of editing ten LaTeX cards inline. Rendered inside a card: the rows bring
 * no padding of their own.
 */
export function AnswersSection({ topicId, numbers, page, highlightedId, onHighlightLayout, onPageChange, onAddNumber, onOpenNumber }: AnswersSectionProps) {
  const styles = useStyles();
  const { dict, m } = useI18n();
  const a = dict.topics.answerManager;
  // What was typed in the editor of a number and waits there: «Сохранить» of the topic does not save it.
  const drafts = useNumberDrafts(topicId);
  const total = numbers.length;
  const pageCount = pageCountOf(total);
  const current = clampPage(page, pageCount);
  const range = pageRange(total, current);
  const visible = pageSlice(numbers, current);
  // The highlighted row sits inside the list, the list inside the section: its offset in the section is
  // known once both have been laid out, in whichever order that happens.
  const offsets = useRef<{ list: number | null; row: number | null }>({ list: null, row: null });
  const reportHighlight = (part: 'list' | 'row', y: number) => {
    offsets.current[part] = y;
    const { list, row } = offsets.current;
    if (list !== null && row !== null) onHighlightLayout?.(list + row);
  };

  const pager = (placement: 'top' | 'bottom') => (
    <View style={styles.pager}>
      <IconButton
        icon="chevronLeft"
        accessibilityLabel={a.prevPage}
        disabled={current <= 1}
        onPress={() => onPageChange(current - 1)}
        testID={`answers-prev-${placement}`}
      />
      {placement === 'top' ? (
        <Select<number>
          options={Array.from({ length: pageCount }, (_, index) => ({ value: index + 1, label: format(m.common.numbers.doneOf, { done: index + 1, total: pageCount }) }))}
          value={current}
          onChange={onPageChange}
          placeholder={dict.topics.widgets.selectPlaceholder}
          closeLabel={m.common.actions.close}
          sheetTitle={a.page}
          accessibilityLabel={a.page}
          size="sm"
          style={styles.grow}
          testID="answers-page-select"
        />
      ) : (
        <Text
          variant="small"
          color="textMuted"
          align="center"
          tabular
          accessibilityLabel={format(a.pageOf, { page: current, total: pageCount })}
          style={styles.grow}
          testID="answers-page-of"
        >
          {format(m.common.numbers.doneOf, { done: current, total: pageCount })}
        </Text>
      )}
      <IconButton
        icon="chevronRight"
        accessibilityLabel={a.nextPage}
        disabled={current >= pageCount}
        onPress={() => onPageChange(current + 1)}
        testID={`answers-next-${placement}`}
      />
    </View>
  );

  const add = <Button label={m.content.edit.addNumber} leftIcon="plus" variant="outline" onPress={onAddNumber} style={styles.add} testID="answers-add" />;

  return (
    <View style={styles.root} testID="edit-answers">
      {/* No title of its own: the section switch above already names it. */}
      {total === 0 ? (
        // SPEC-GAP: the site's manager has no empty state (a saved topic always has numbers); a topic
        // without numbers shows the view screen's empty title.
        <EmptyState variant="plain" title={dict.topics.viewNumbers.emptyTitle} action={add} testID="answers-empty" />
      ) : (
        <>
          {/* «Показаны номера 1-10 из 24» is spoken; the eye gets the pager — «1/3» — and only when there is more than a page. */}
          {pageCount > 1 ? (
            <View accessibilityLabel={format(a.shownRange, { start: range.start, end: range.end, total })}>{pager('top')}</View>
          ) : null}

          <View onLayout={highlightedId ? (event) => reportHighlight('list', event.nativeEvent.layout.y) : undefined}>
            {visible.map((entry, index) => {
              const view = numberRowView(entry, drafts.get(entry.id) ?? null, a);
              const row = (
                <ListRow
                  key={entry.id}
                  inset={0}
                  title={format(dict.topics.widgets.numberLabel, { number: entry.number })}
                  // Two parts are as long as a narrow phone's row: the line breaks between them, never inside one.
                  subtitle={keepTimes(view.parts.map(keepTogether).join(' · ')) || undefined}
                  subtitleLines={2}
                  subtitleTone={view.warning ? 'warning' : 'muted'}
                  right={
                    <View style={styles.dots}>
                      <TextDot state={view.condition} />
                      <TextDot state={view.answer} />
                    </View>
                  }
                  selected={entry.id === highlightedId}
                  divider={index < visible.length - 1}
                  style={entry.id === highlightedId ? styles.highlighted : undefined}
                  onPress={() => onOpenNumber(entry)}
                  accessibilityLabel={[format(m.content.edit.openNumber, { number: entry.number }), ...view.parts].join('. ')}
                  testID={`answers-number-${entry.number}`}
                />
              );
              // Only the highlighted row reports where it is.
              return entry.id === highlightedId && onHighlightLayout ? (
                <View key={entry.id} onLayout={(event) => reportHighlight('row', event.nativeEvent.layout.y)}>
                  {row}
                </View>
              ) : (
                row
              );
            })}
          </View>

          {/* Where one looks for it: the list is here, and the only way to a new number was a text field of another section. */}
          {add}
          {pageCount > 1 ? pager('bottom') : null}
        </>
      )}
    </View>
  );
}

/** One mark of a number: filled — saved, hollow — nothing there, yellow — typed and not saved. The row says it in words. */
function TextDot({ state }: { state: NumberTextState }) {
  const styles = useStyles();
  return <View style={[styles.dot, state === 'saved' ? styles.saved : state === 'unsaved' ? styles.unsaved : null]} />;
}

const useStyles = makeStyles((t) => ({
  root: { gap: t.space.md },
  pager: { flexDirection: 'row', alignItems: 'center', gap: t.space.md },
  grow: { flex: 1, minWidth: 0 },
  add: { alignSelf: 'flex-start' },
  // Two marks of a number: the statement, then the answer. Hollow = not saved yet.
  dots: { flexDirection: 'row', alignItems: 'center', gap: t.space.xxs },
  dot: {
    width: t.sizes.titleDot,
    height: t.sizes.titleDot,
    borderRadius: t.radii.full,
    borderWidth: t.borders.interactive,
    borderColor: t.colors.textMuted,
  },
  saved: { borderColor: t.colors.label, backgroundColor: t.colors.label },
  unsaved: { borderColor: t.status.YELLOW.solid, backgroundColor: t.status.YELLOW.solid },
  // The rows have no side padding inside the card: the fill of the highlighted one gets its own.
  highlighted: { marginHorizontal: -t.space.sm, paddingHorizontal: t.space.sm, borderRadius: t.radii.md },
}));

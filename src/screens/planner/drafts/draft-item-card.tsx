import type { ReactNode } from 'react';
import { View } from 'react-native';

import type { HomeworkPlanItem } from '@/api/types';
import { MathContent } from '@/components/math';
import { statusLabel } from '@/components/numbers';
import { shortDay } from '@/domain/dates';
import { isCountedAsSolved } from '@/domain/homework-solved';
import { factsOf, keepTogether } from '@/domain/keep-together';
import { capitalized, uncapitalized } from '@/domain/text';
import { format, useI18n } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';
import { Card, Chip, FactLine, IconButton, Text, accessibilityLabelOf } from '@/ui';

export type DraftItemCardProps = {
  item: HomeworkPlanItem;
  /** Deadline of an active homework of the student with this number: «уже в ДЗ до 24 дек.». */
  inHomeworkUntil: string | null;
  /** «На занятии сегодня, ещё без отметки», «Уже в ДЗ до 25 дек., просрочено» (`useStudentNumberFacts`): it warns, nothing is forbidden. */
  note?: string | null;
  /** The homework is issued: the set is read-only, and nothing is said about what could stand in its way. */
  issued: boolean;
  /** Another request of this student is running, or set saves are cooling down. */
  busy: boolean;
  /** The number that has just been taken out with this very bin, while it can be put back. */
  removed?: ReactNode;
  onRemove: () => void;
};

/**
 * The ONE card of the number picked in a draft's set (98 R17): the number with the student's own mark — or, without one,
 * the word why the AI took it — where else he has it already, the statement, and «убрать». A number that is counted already asks to be removed: the
 * homework would be refused with it. There are no results, solutions or history here — the student has not seen the draft.
 */
export function DraftItemCard({ item, inHomeworkUntil, note = null, issued, busy, removed, onRemove }: DraftItemCardProps) {
  const styles = useStyles();
  const theme = useTheme();
  const { dict, m, locale, zone } = useI18n();
  const numberSign = format(dict.planner.common.numberSign, { n: item.number });
  const reasons: Record<string, string> = dict.planner.reasons;

  const status = item.studentStatus;
  const statusText = status ? statusLabel(status, m.common.statuses) : null;
  // «Новое» says nothing about a number without a mark; «Пробел» and «Повторение» do.
  const reason = !status && item.reason !== 'NEW' ? (reasons[item.reason] ?? null) : null;
  const counted = !issued && isCountedAsSolved(status);
  // Of a counted number the chip says all there is to do: «решено · уже в ДЗ до 31 дек.» sent the student to solve it again.
  const warns = !issued && !counted;
  const until =
    warns && inHomeworkUntil ? keepTogether(format(dict.planner.lessonBoard.row.inHomeworkUntil, { date: shortDay(inHomeworkUntil, locale, zone) })) : null;
  const word = statusText ?? reason;
  // A caption that is a sentence begins with a capital, as the same words on the cards of «Добавить номер».
  const before = [word, until && word === null ? capitalized(until) : until].filter((part): part is string => part !== null);
  const noted = warns && note ? factsOf(before.length > 0 ? uncapitalized(note) : note) : [];
  const facts = [...before, ...noted];
  const blocked = dict.planner.homeworkPlans.board.solvedChip;

  return (
    <View style={styles.block} testID={`draft-item-${item.homeworkNumberId}`}>
      <View style={styles.head}>
        <View accessible accessibilityLabel={accessibilityLabelOf([numberSign, ...facts, counted ? blocked : null])} style={styles.titles}>
          <Text variant="bodyBold" tabular numberOfLines={1}>
            {numberSign}
          </Text>
          {facts.length > 0 ? (
            <View style={styles.caption}>
              {status ? <View style={[styles.dot, { backgroundColor: theme.status[status].solid }]} /> : null}
              <FactLine facts={facts} style={styles.captionText} testID={`draft-item-facts-${item.homeworkNumberId}`} />
            </View>
          ) : null}
        </View>
        {!issued ? (
          <IconButton
            icon="trash"
            variant="ghost"
            // Quiet, as on the student card and the lesson board: red belongs to the statuses.
            tint={theme.colors.textMuted}
            accessibilityLabel={format(dict.planner.homeworkPlans.board.removeNumber, { n: item.number })}
            disabled={busy}
            onPress={onRemove}
            testID={`draft-item-remove-${item.homeworkNumberId}`}
          />
        ) : null}
      </View>
      {removed}
      {counted ? <Chip tone="red" label={blocked} testID={`draft-item-counted-${item.homeworkNumberId}`} /> : null}
      {item.conditionLatex ? (
        <Card>
          <MathContent value={item.conditionLatex} variant="bare" />
        </Card>
      ) : (
        <Text variant="small" color="textMuted">
          {m.common.math.noStatement}
        </Text>
      )}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  block: { gap: t.space.md },
  head: { flexDirection: 'row', alignItems: 'center', gap: t.space.xs, minHeight: t.sizes.control.md },
  titles: { flex: 1, minWidth: 0 },
  caption: { flexDirection: 'row', alignItems: 'center', gap: t.space.xs },
  captionText: { flexShrink: 1 },
  dot: { width: t.sizes.titleDot, height: t.sizes.titleDot, borderRadius: t.radii.full },
}));

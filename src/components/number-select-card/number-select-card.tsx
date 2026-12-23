import { Platform, View } from 'react-native';

import type { HomeworkNumberStatus } from '@/api/types';
import { NumberStatusMark } from '@/components/numbers/number-status-mark';
import { MathContent } from '@/components/math';
import { format, useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { Card, CheckMark, Skeleton, Text } from '@/ui';

export type NumberSelectCardProps = {
  number: string;
  /**
   * The student's status; `null` = «Не отмечено». Absent (`undefined`) = unknown — the board's add sheet
   * picks from the bank, which has no student statuses: no badge at all (94 R18).
   */
  status?: HomeworkNumberStatus | null;
  selected: boolean;
  /**
   * Statement of the problem; `null` — none (or its read failed). Absent (`undefined`) — still loading: a
   * skeleton of one line holds its place, so the grid does not jump when it arrives.
   */
  conditionLatex?: string | null;
  /** Footnote under the statement, e.g. «Уже был на занятии», «Уже выдан с дедлайном». */
  footnote?: string | null;
  /**
   * The card cannot be toggled right now and is dimmed: a request is in flight, or no more numbers fit and this
   * one is not picked (the owner of the limit passes it for unpicked cards only).
   */
  disabled?: boolean;
  onToggle: () => void;
  testID?: string;
};

/**
 * Selectable number card (`NumberSelectCard` of the site, docs/spec/08-design-system.md §5.4): check mark
 * on the left and the student's traffic-light badge on the right, «№ N», the statement and a footnote.
 * The whole card toggles. One component for every place where a teacher picks numbers for a student —
 * assigning homework on the student card and composing a lesson by hand.
 */
export function NumberSelectCard({ number, status, selected, conditionLatex, footnote, disabled, onToggle, testID }: NumberSelectCardProps) {
  const styles = useStyles();
  const { dict } = useI18n();
  const name = format(dict.topics.widgets.numberSelectAria, { number });
  // The card is one element for a screen reader (iOS reads none of its children): the student's status
  // — what the card exists to show — and the footnote are in the name, the statement in the hint. An
  // unknown status (the bank) is not said at all.
  const statusText = status === undefined ? null : status ? dict.status[status].label : dict.student.statusBadge.unmarked;
  const statement = conditionLatex?.trim() ?? '';
  return (
    <Card
      selected={selected}
      disabled={disabled}
      onPress={onToggle}
      accessibilityLabel={name}
      // The footnote changes what a tap means («already assigned»): it is part of the spoken name too.
      accessibilityParts={[statusText, footnote]}
      // The source text, as `MathContent` gives it to screen readers everywhere else.
      accessibilityHint={statement === '' ? undefined : statement}
      testID={testID}
      style={styles.card}
    >
      <View style={styles.top}>
        <CheckMark checked={selected} />
        {/* Status is colour: a dot for a solved number, a word only for «не решено» (design doc §1a). */}
        {status === undefined ? null : <NumberStatusMark status={status} />}
      </View>
      <Text variant="numberTitle" tabular>
        {number}
      </Text>
      {conditionLatex ? (
        // A formula is a web view on a phone: without `pointerEvents` it would swallow the tap that toggles
        // the card. On web a pressable card is a <button>, whose centred text the formula markup would inherit.
        <View style={styles.statement}>
          <MathContent value={conditionLatex} />
        </View>
      ) : conditionLatex === undefined ? (
        <Skeleton height={52} radius="lg" />
      ) : null}
      {footnote ? (
        <Text variant="caption" color="textMuted">
          {footnote}
        </Text>
      ) : null}
    </Card>
  );
}

const useStyles = makeStyles((t) => ({
  card: { gap: t.space.sm },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: t.space.md },
  // `textAlign` only for the web's <button> (see above); a native view ignores text styles.
  statement: { pointerEvents: 'none', ...(Platform.OS === 'web' ? { textAlign: 'left' as const } : null) },
}));

import { Platform, View } from 'react-native';

import type { HomeworkNumberStatus } from '@/api/types';
import { NumberStatusMark } from '@/components/numbers/number-status-mark';
import { MathContent, buildMathDocument } from '@/components/math';
import { factsOf } from '@/domain/keep-together';
import { numberLevel } from '@/domain/number-level';
import { format, useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { Card, CheckMark, FactLine, Skeleton, Text } from '@/ui';

export type NumberSelectCardProps = {
  number: string;
  /**
   * The student's status; `null` = «Не отмечено». Absent (`undefined`) = unknown — the board's add sheet
   * picks from the bank, which has no student statuses: no badge at all (94 R18).
   */
  status?: HomeworkNumberStatus | null;
  selected: boolean;
  /**
   * Statement of the problem; `null` or blank — the platform has none, and the card says so: a bare number was picked unseen.
   * Absent (`undefined`) — still loading: a skeleton of one line holds its place, so the grid does not jump when it arrives.
   */
  conditionLatex?: string | null;
  /** The statements could not be read (the grid says it above the cards): that there is none is not known. */
  conditionUnread?: boolean;
  /** What is known of the number for this student, over the statement, e.g. «Уже был на занятии», «Уже выдан с дедлайном». */
  footnote?: string | null;
  /**
   * The card cannot be toggled right now and is dimmed: a request is in flight, or no more numbers fit and this
   * one is not picked (the owner of the limit passes it for unpicked cards only).
   */
  disabled?: boolean;
  /**
   * The card is itself a soft panel (it stands inside a card, not on the page or a sheet): the statement goes straight on
   * it. A second soft panel would be an invisible box that only shifts the text off the line of the mark.
   */
  soft?: boolean;
  onToggle: () => void;
  testID?: string;
};

/**
 * Selectable number card (`NumberSelectCard` of the site): the check mark, the number and the student's status in
 * one row, under it what is known of it for him, then the statement.
 * The whole card toggles. One component for every place where a teacher picks numbers for a student —
 * assigning homework on the student card and composing a lesson by hand.
 */
export function NumberSelectCard({ number, status, selected, conditionLatex, conditionUnread = false, footnote, disabled, soft = false, onToggle, testID }: NumberSelectCardProps) {
  const styles = useStyles();
  const { dict, m } = useI18n();
  const name = format(dict.topics.widgets.numberSelectAria, { number });
  // The card is one element for a screen reader (iOS reads none of its children): the student's status
  // — what the card exists to show — and the footnote are in the name, the statement in the hint. An
  // unknown status (the bank) is not said at all.
  const statusText = status === undefined ? null : status ? dict.status[status].label : dict.student.statusBadge.unmarked;
  const statement = conditionLatex?.trim() ?? '';
  // The words of the number search; a number of another kind («118», «010210») has no level and says nothing.
  const level = numberLevel(number);
  const levelText = level === null ? null : format(dict.numberSearch.level, { n: level });
  const missing = conditionLatex !== undefined && statement === '' && !conditionUnread ? m.common.math.noStatement : null;
  const broken = statement !== '' && buildMathDocument(statement).broken ? m.common.math.brokenFormula : null;
  return (
    <Card
      selected={selected}
      disabled={disabled}
      onPress={onToggle}
      accessibilityLabel={name}
      // The footnote changes what a tap means («already assigned»): it is part of the spoken name too.
      accessibilityParts={[levelText, statusText, missing, broken, footnote]}
      // The source text, as `MathContent` gives it to screen readers everywhere else.
      accessibilityHint={statement === '' ? undefined : statement}
      testID={testID}
      style={styles.card}
    >
      <View style={styles.top}>
        <CheckMark checked={selected} />
        <Text variant="numberTitle" tabular numberOfLines={1} style={styles.number}>
          {number}
        </Text>
        {levelText ? (
          <Text variant="small" color="textMuted" numberOfLines={1}>
            {levelText}
          </Text>
        ) : null}
        {/* Status is colour: a dot for a solved number, a word only for «не решено» (design doc §1a). */}
        {status === undefined ? null : <NumberStatusMark status={status} />}
      </View>
      {footnote ? (
        // «Уже был на занятии · уже в ДЗ до 5 нояб.» — over the statement: under a long one it was read after the card had been picked (round 9).
        <FactLine variant="caption" facts={factsOf(footnote)} />
      ) : null}
      {conditionLatex && statement !== '' ? (
        // A formula is a web view on a phone: without `pointerEvents` it would swallow the tap that toggles
        // the card. On web a pressable card is a <button>, whose centred text the formula markup would inherit.
        <View style={styles.statement}>
          <MathContent value={conditionLatex} variant={soft ? 'bare' : 'card'} />
        </View>
      ) : conditionLatex === undefined ? (
        <Skeleton height={52} radius="lg" />
      ) : missing ? (
        <Text variant="small" color="textMuted">
          {missing}
        </Text>
      ) : null}
    </Card>
  );
}

const useStyles = makeStyles((t) => ({
  // Two cards of one row end on one line (a list gives its cells the height of the tallest one).
  card: { gap: t.space.sm, flexGrow: 1 },
  top: { flexDirection: 'row', alignItems: 'center', gap: t.space.md },
  number: { flex: 1 },
  // `textAlign` only for the web's <button> (see above); a native view ignores text styles.
  statement: { pointerEvents: 'none', ...(Platform.OS === 'web' ? { textAlign: 'left' as const } : null) },
}));

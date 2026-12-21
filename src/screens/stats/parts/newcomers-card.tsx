import type { Ref } from 'react';
import { View, type ViewInstance } from 'react-native';

import { describeNewcomer, RISK_INACTIVE_DAYS, type RiskNewcomer, type RiskTextContext } from '@/domain/platform-statistics';
import { format, plural, useI18n } from '@/i18n';
import { Hint } from '@/providers';
import { makeStyles } from '@/theme';
import { ListCard, ListRow, SectionCaption, Text, useRowInset } from '@/ui';

import { countedCaption } from '../logic';

export type NewcomersCardProps = {
  newcomers: readonly RiskNewcomer[];
  total: number;
  context: RiskTextContext;
  onPress: (studentId: string) => void;
  /** The block the pulse sheet's «Ещё не начинали» link scrolls to. */
  ref?: Ref<ViewInstance>;
};

/**
 * «Новички, которые ещё не начинали» under the risk list (93-sync-developer §3.5.1): accounts younger than
 * the risk window with no activity yet — the name and how long ago the account was created. Nothing when
 * there are none.
 */
export function NewcomersCard({ newcomers, total, context, onPress, ref }: NewcomersCardProps) {
  const styles = useStyles();
  const inset = useRowInset();
  const { locale, dict } = useI18n();
  const t = dict.planner.statistics.risk;
  const more = total - newcomers.length;
  return (
    <View ref={ref} collapsable={false} style={styles.block} testID="stats-newcomers">
      <SectionCaption>{countedCaption(t.newcomersTitle, total)}</SectionCaption>
      <ListCard>
        {newcomers.map((newcomer, index) => (
          <ListRow
            key={newcomer.id}
            title={newcomer.name}
            subtitle={describeNewcomer(newcomer, context)}
            onPress={() => onPress(newcomer.id)}
            divider={index < newcomers.length - 1}
            inset={inset}
            testID={`stats-newcomer-${newcomer.id}`}
          />
        ))}
      </ListCard>
      {more > 0 ? (
        <Text variant="small" color="textMuted" style={styles.line}>
          {plural(locale, more, t.newcomersMoreForms)}
        </Text>
      ) : null}
      <Hint>
        <Text variant="small" color="textMuted" style={styles.line}>
          {format(t.newcomersHint, { days: RISK_INACTIVE_DAYS })}
        </Text>
      </Hint>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  block: { gap: t.space.xs },
  line: { paddingHorizontal: t.space.xxs },
}));

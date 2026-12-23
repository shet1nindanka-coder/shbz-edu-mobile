import { useState } from 'react';
import { View } from 'react-native';

import { STATS_PRESETS, type StatsPreset, type StatsSelection } from '@/api/types';
import { useDateTimeLabels } from '@/components/date-time';
import { mskToday } from '@/domain/moscow-time';
import { useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { BottomSheet, Button, DateTimeField, Icon, ListCard, ListRow, Text } from '@/ui';

export type PeriodSheetProps = {
  visible: boolean;
  /** The period of the page. */
  selection: StatsSelection;
  /** What the fields of «Свои даты» start with. */
  customDays: { from: string; to: string };
  /** The first day that can be picked (Moscow). */
  minDay: string;
  onPick: (selection: StatsSelection) => void;
  onClose: () => void;
};

/**
 * The period of the whole page: five rows, the current one ticked. A preset is taken at once; «Свои даты» unfolds two days
 * and «Показать». They are Moscow days: the bounds of a rule, not instants the reader looks at.
 */
export function PeriodSheet({ visible, selection, customDays, minDay, onPick, onClose }: PeriodSheetProps) {
  const { dict, m } = useI18n();
  const t = dict.planner.statistics;
  return (
    <BottomSheet visible={visible} onClose={onClose} closeLabel={m.common.actions.close} title={t.periodAria} testID="stats-period-sheet">
      {/* Mounted with the sheet: every opening starts from the period of the page. */}
      <PeriodChoice selection={selection} customDays={customDays} minDay={minDay} onPick={onPick} />
    </BottomSheet>
  );
}

function PeriodChoice({ selection, customDays, minDay, onPick }: Pick<PeriodSheetProps, 'selection' | 'customDays' | 'minDay' | 'onPick'>) {
  const styles = useStyles();
  const { dict, locale } = useI18n();
  const t = dict.planner.statistics;
  const dateLabels = useDateTimeLabels();
  const [preset, setPreset] = useState<StatsPreset>(selection.preset);
  const [from, setFrom] = useState(customDays.from);
  const [to, setTo] = useState(customDays.to);
  const press = (next: StatsPreset) => {
    if (next === 'custom') setPreset('custom');
    else onPick({ preset: next });
  };
  const field = (value: string, onChange: (value: string) => void, label: string, name: string, testID: string) => (
    <View style={styles.field}>
      {/* The label is not the field's own: the picker would be titled «С». Its title is the full name. */}
      <Text variant="label" color="label" aria-hidden>
        {label}
      </Text>
      <DateTimeField
        mode="date"
        value={value}
        onChange={onChange}
        today={mskToday}
        minDay={minDay}
        maxDay={mskToday()}
        accessibilityLabel={name}
        placeholder={name}
        labels={dateLabels}
        locale={locale}
        testID={testID}
      />
    </View>
  );
  return (
    <View style={styles.body}>
      <ListCard>
        {STATS_PRESETS.map((key, index) => (
          <ListRow
            key={key}
            title={t.periods[key].label}
            right={key === preset ? <Icon name="check" size={20} color="textStrong" /> : undefined}
            onPress={() => press(key)}
            divider={index < STATS_PRESETS.length - 1}
            inset={0}
            accessibilityLabel={key === preset ? `${t.periodAria}: ${t.periods[key].label}` : t.periods[key].label}
            testID={`stats-period-${key}`}
          />
        ))}
      </ListCard>
      {preset === 'custom' ? (
        <View style={styles.custom} testID="stats-period-custom-fields">
          <View style={styles.days}>
            {field(from, setFrom, t.custom.from, t.custom.fromAria, 'stats-period-from')}
            {field(to, setTo, t.custom.to, t.custom.toAria, 'stats-period-to')}
          </View>
          <Button
            label={t.custom.apply}
            disabled={!from || !to}
            onPress={() => onPick({ preset: 'custom', from, to })}
            testID="stats-period-apply"
          />
        </View>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  body: { gap: t.space.md },
  custom: { gap: t.space.lg },
  days: { flexDirection: 'row', gap: t.space.md },
  field: { flex: 1, minWidth: 0, gap: t.space.xs },
}));

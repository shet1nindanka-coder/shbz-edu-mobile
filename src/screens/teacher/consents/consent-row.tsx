import type { Ref } from 'react';
import { View, type ViewInstance } from 'react-native';

import type { StudentConsentRow } from '@/api/types';
import { useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { Avatar, Chip, ListRow, Text, accessibilityLabelOf } from '@/ui';

import { usePanelRow } from '../students/use-panel-row';
import { aiChip, consentLine, waitsForTeacher } from './words';

export type ConsentRowProps = {
  row: StudentConsentRow;
  now: number;
  /** Tablet: the panel beside the list is about him; phone: the panel was, before the window became narrow. */
  selected: boolean;
  /** The list stands in a panel of a tablet. */
  panel: boolean;
  divider: boolean;
  onPress: (row: StudentConsentRow) => void;
  /** Of the row the page scrolls to (`useChosenRow`). */
  rowRef?: Ref<ViewInstance>;
};

/**
 * One student of «Согласия родителей» (100 §6.4 R18): the name with «с нейросетью» / «без нейросети» in its line — grey both, green is «решено» —,
 * and under it the whole state, up to three lines: it is what the page is opened for. It is darker while the next move is the teacher's.
 * No button of its own: the row opens the message.
 */
export function ConsentRow({ row, now, selected, panel, divider, onPress, rowRef }: ConsentRowProps) {
  const styles = useStyles();
  const panelRow = usePanelRow();
  const { dict, locale, zone } = useI18n();
  const t = dict.consent.teacher;
  const chip = aiChip(row.ai, t.chips);
  const line = consentLine(row, { texts: t, locale, zone, now, chip: true });
  return (
    <View ref={rowRef} collapsable={false}>
      <ListRow
        title={row.name}
        titleLines={2}
        titleRight={chip ? <Chip label={chip} tone="muted" testID={`consent-chip-${row.id}`} /> : undefined}
        subtitleNode={
          <View style={styles.texts}>
            {/* Two of one name are told apart by the login only. */}
            {row.login ? (
              <Text variant="small" color="textMuted" numberOfLines={1}>
                {row.login}
              </Text>
            ) : null}
            <Text variant="small" color={waitsForTeacher(row.parent) ? 'label' : 'textMuted'} numberOfLines={3}>
              {line}
            </Text>
          </View>
        }
        left={<Avatar name={row.name} tone="neutral" />}
        selected={selected}
        {...(panel ? panelRow(selected, divider) : { divider })}
        onPress={() => onPress(row)}
        accessibilityLabel={accessibilityLabelOf([row.name, row.login ? `${dict.students.credentials.login}: ${row.login}` : null, chip, line], '. ')}
        testID={`consent-row-${row.id}`}
      />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  texts: { gap: t.space.xxxs },
}));

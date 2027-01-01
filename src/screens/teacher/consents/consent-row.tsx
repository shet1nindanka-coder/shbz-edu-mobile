import type { Ref } from 'react';
import { View, type ViewInstance } from 'react-native';

import type { StudentConsentRow } from '@/api/types';
import { useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { Avatar, Chip, ListRow, Text, accessibilityLabelOf } from '@/ui';

import { usePanelRow } from '../students/use-panel-row';
import { useConsentLine } from './use-consent-line';
import { aiChip } from './words';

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
 * and under it the whole state, up to three lines, rarely four: it is what the page is opened for. At the right «пора», when a parent has been waited for long
 * enough to be reminded.
 * No button of its own: the row opens the message.
 */
export function ConsentRow({ row, now, selected, panel, divider, onPress, rowRef }: ConsentRowProps) {
  const styles = useStyles();
  const panelRow = usePanelRow();
  const { dict, m } = useI18n();
  const chip = aiChip(row.ai, dict.consent.teacher.chips);
  const line = useConsentLine()(row, now, { list: true });
  // By a shade of grey whose move it is was not seen (four people, round 9): the word of «Звонки», in its colour.
  const due = row.parent === 'remind' ? m.teacher.consents.due : null;
  return (
    <View ref={rowRef} collapsable={false}>
      <ListRow
        title={row.name}
        titleLines={3}
        titleRight={chip ? <Chip label={chip} tone="muted" testID={`consent-chip-${row.id}`} /> : undefined}
        subtitleNode={
          <View style={styles.texts}>
            {/* Two of one name are told apart by the login only. */}
            {row.login ? (
              <Text variant="small" color="textMuted" numberOfLines={1}>
                {row.login}
              </Text>
            ) : null}
            {/* Three lines; of one who has not decided and whose parent was reminded beside «пора» of a small phone a fourth, or «ответа нет» was cut. */}
            <Text variant="small" color="textMuted" numberOfLines={4}>
              {line}
            </Text>
          </View>
        }
        left={<Avatar name={row.name} tone="neutral" />}
        right={due ? <Chip label={due} tone="yellow" testID={`consent-due-${row.id}`} /> : undefined}
        selected={selected}
        {...(panel ? panelRow(selected, divider) : { divider })}
        onPress={() => onPress(row)}
        accessibilityLabel={accessibilityLabelOf([row.name, row.login ? `${dict.students.credentials.login}: ${row.login}` : null, due, chip, line], '. ')}
        testID={`consent-row-${row.id}`}
      />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  texts: { gap: t.space.xxxs },
}));

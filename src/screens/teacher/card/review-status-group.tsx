import type { StyleProp, ViewStyle } from 'react-native';

import type { HomeworkNumberStatus } from '@/api/types';
import { HOMEWORK_STATUS_ORDER } from '@/domain/statuses';
import { format, useI18n } from '@/i18n';
import { StatusOptionGroup } from '@/ui';

export type ReviewStatusGroupProps = {
  /** The number as recorded, for the name of the group. */
  number: string;
  value: HomeworkNumberStatus | null;
  /** Pressing the lit mark takes it off (`null`). */
  onChange: (value: HomeworkNumberStatus | null) => void;
  disabled: boolean;
  testID: string;
  style?: StyleProp<ViewStyle>;
};

/** The three marks of a homework number in words, in a row: «решено · с ошибками · не решено». */
export function ReviewStatusGroup({ number, value, onChange, disabled, testID, style }: ReviewStatusGroupProps) {
  const { m } = useI18n();
  const { statuses } = m.common;
  return (
    <StatusOptionGroup
      accessibilityLabel={format(m.teacher.review.statusAria, { n: number })}
      options={HOMEWORK_STATUS_ORDER.map((status) => ({ value: status, label: statuses[status].label, tone: status, accessibilityLabel: statuses[status].group }))}
      value={value}
      onChange={onChange}
      columns={3}
      disabled={disabled}
      testID={testID}
      style={style}
    />
  );
}

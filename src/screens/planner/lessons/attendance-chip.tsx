import type { AttendanceStatus } from '@/api/types';
import { attendanceLabelFor } from '@/domain/attendance';
import { format, useI18n } from '@/i18n';
import { Chip, PressableScale, type ChipTone } from '@/ui';

export type AttendanceChipProps = {
  value: AttendanceStatus;
  /** The label follows the student's gender: «был / была», «присутствие» when it cannot be told. */
  studentName: string;
  disabled?: boolean;
  /** Opens the choice (`AttendanceSheet`). */
  onPress: () => void;
  testID?: string;
};

const TONES: Record<AttendanceStatus, ChipTone> = {
  UNKNOWN: 'muted',
  PRESENT: 'green',
  LATE: 'yellow',
  ABSENT: 'red',
  EXCUSED: 'muted',
};

/**
 * The attendance mark of a student, from the lesson's start; it goes into the student's PDF report. The site's toggle goes round
 * with every click (был → опоздал → не был → по уважительной) and saves each step: on a phone «не был» was reached through a green
 * «был» that was saved on the way. Here a press opens the four words, and one more press chooses.
 */
export function AttendanceChip({ value, studentName, disabled = false, onPress, testID }: AttendanceChipProps) {
  const { dict } = useI18n();
  const label = attendanceLabelFor(dict.planner.attendance.labels[value], studentName);
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={format(dict.schedule.board.attendanceAria, { label })}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={8}
      testID={testID}
    >
      <Chip tone={TONES[value]} icon="userCheck" label={label} rightIcon="chevronDown" />
    </PressableScale>
  );
}

import type { AttendanceStatus } from '@/api/types';
import { nextAttendance } from '@/domain/attendance';
import { format, useI18n } from '@/i18n';
import { Chip, PressableScale, type ChipTone } from '@/ui';

export type AttendanceChipProps = {
  value: AttendanceStatus;
  disabled?: boolean;
  onChange: (next: AttendanceStatus) => void;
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
 * The attendance mark of a student (the site's `LessonAttendanceToggle`): a chip that cycles on a press —
 * был → опоздал → не был → по уважительной → был. It is shown from the lesson's start; the mark goes into the
 * student's PDF report.
 */
export function AttendanceChip({ value, disabled = false, onChange, testID }: AttendanceChipProps) {
  const { dict } = useI18n();
  const labels = dict.planner.attendance.labels;
  const label = labels[value].label;
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={format(dict.schedule.board.attendanceAria, { label })}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={() => onChange(nextAttendance(value))}
      hitSlop={8}
      testID={testID}
    >
      <Chip tone={TONES[value]} icon="userCheck" label={label} />
    </PressableScale>
  );
}

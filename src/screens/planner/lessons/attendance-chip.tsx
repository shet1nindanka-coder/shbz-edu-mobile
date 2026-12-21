import type { AttendanceStatus } from '@/api/types';
import { attendanceLabelFor, nextAttendance } from '@/domain/attendance';
import { format, useI18n } from '@/i18n';
import { Chip, PressableScale, type ChipTone } from '@/ui';

export type AttendanceChipProps = {
  value: AttendanceStatus;
  /** The label follows the student's gender: «был / была», «присутствие» when it cannot be told. */
  studentName: string;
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
export function AttendanceChip({ value, studentName, disabled = false, onChange, testID }: AttendanceChipProps) {
  const { dict } = useI18n();
  const label = attendanceLabelFor(dict.planner.attendance.labels[value], studentName);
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

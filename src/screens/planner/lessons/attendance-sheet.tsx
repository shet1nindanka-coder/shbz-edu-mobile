import { View } from 'react-native';

import type { AttendanceStatus } from '@/api/types';
import { attendanceLabelFor } from '@/domain/attendance';
import { format, useI18n } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';
import { BottomSheet, Icon, ListRow } from '@/ui';

export type AttendanceSheetProps = {
  visible: boolean;
  /** The student's name: the title says whose mark it is, the words follow the gender. */
  studentName: string;
  value: AttendanceStatus;
  onChange: (next: AttendanceStatus) => void;
  onClose: () => void;
  onClosed?: () => void;
};

/** In the order of the site's toggle; «не отмечено» is no mark to choose. */
const CHOICES: readonly AttendanceStatus[] = ['PRESENT', 'LATE', 'ABSENT', 'EXCUSED'];

/** «Посещаемость · Кирилл Зайцев»: four words, the one that stands now has a check. One press saves it and closes the sheet. */
export function AttendanceSheet({ visible, studentName, value, onChange, onClose, onClosed }: AttendanceSheetProps) {
  const styles = useStyles();
  const theme = useTheme();
  const { dict, m } = useI18n();
  return (
    <BottomSheet visible={visible} onClose={onClose} onClosed={onClosed} closeLabel={m.common.actions.close} title={format(m.planner.lessonBoard.attendanceTitle, { name: studentName })} testID="lesson-attendance-sheet">
      <View style={styles.list}>
        {CHOICES.map((choice, index) => {
          const label = attendanceLabelFor(dict.planner.attendance.labels[choice], studentName);
          return (
            <ListRow
              key={choice}
              title={label}
              right={choice === value ? <Icon name="check" size={theme.sizes.icon.md} color="textStrong" /> : undefined}
              selected={choice === value}
              divider={index < CHOICES.length - 1}
              inset={theme.space.card}
              onPress={() => {
                if (choice !== value) onChange(choice);
                onClose();
              }}
              style={styles.row}
              accessibilityLabel={label}
              testID={`lesson-attendance-${choice}`}
            />
          );
        })}
      </View>
    </BottomSheet>
  );
}

const useStyles = makeStyles((t) => ({
  // The rows run to the edges of the sheet, as the rows of a menu.
  list: { marginHorizontal: -t.space.card },
  row: { minHeight: t.sizes.control.lg },
}));

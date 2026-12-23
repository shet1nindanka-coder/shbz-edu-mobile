import { View } from 'react-native';

import type { DeveloperPanelData } from '@/api/types';
import { useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { BottomSheet, Button, CheckRow, EmptyState } from '@/ui';

import { pickedCallTeachers, toggleCallTeacher } from './settings-form';

export type CallTeachersSheetProps = {
  visible: boolean;
  teachers: DeveloperPanelData['teachers'];
  /** The value of the setting: ids joined with «,». */
  value: string;
  onChange: (value: string) => void;
  onClose: () => void;
};

/**
 * «Учителя» of the video-call setting (95-sync-developer §3.6.3): a check row per teacher of the school. It edits the
 * draft of the form — «Сохранить» of the settings stores it, so the sheet has only «Готово».
 */
export function CallTeachersSheet({ visible, teachers, value, onChange, onClose }: CallTeachersSheetProps) {
  const styles = useStyles();
  const { dict, m } = useI18n();
  const picked = new Set(pickedCallTeachers(value, teachers).map((teacher) => teacher.id));
  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      closeLabel={m.common.actions.close}
      title={dict.planner.devPanel.settings.callsTeachers}
      footer={<Button label={m.common.actions.done} onPress={onClose} testID="call-teachers-done" />}
      testID="call-teachers-sheet"
    >
      {teachers.length > 0 ? (
        <View style={styles.list}>
          {teachers.map((teacher) => (
            <CheckRow
              key={teacher.id}
              label={teacher.name}
              checked={picked.has(teacher.id)}
              onChange={() => onChange(toggleCallTeacher(value, teacher.id))}
              testID={`call-teacher-${teacher.id}`}
            />
          ))}
        </View>
      ) : (
        <EmptyState variant="plain" title={dict.planner.devPanel.settings.callsNoTeachers} testID="call-teachers-empty" />
      )}
    </BottomSheet>
  );
}

const useStyles = makeStyles((t) => ({
  list: { gap: t.space.xs, paddingTop: t.space.xs },
}));

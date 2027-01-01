import { format, useI18n } from '@/i18n';
import { TextButton } from '@/ui';

/** «Открыть» of the line that says who has been added: the next thing done is on his card. Spoken it says whose. */
export function OpenStudent({ student, onPress, testID }: { student: { id: string; name: string }; onPress: (student: { id: string }) => void; testID: string }) {
  const { dict, m } = useI18n();
  return <TextButton label={dict.planner.common.open} accessibilityLabel={format(m.teacher.students.openCardOf, { name: student.name })} onPress={() => onPress(student)} testID={testID} />;
}

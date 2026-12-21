import { View } from 'react-native';

import type { LessonLeaderControl } from '@/api/types';
import { format, useI18n } from '@/i18n';
import { Hint } from '@/providers';
import { makeStyles } from '@/theme';
import { BottomSheet, IconButton, ListCard, ListRow, Select, Text } from '@/ui';

import { withLeader, withoutLeader } from './board-logic';

export type LeadersSheetProps = {
  visible: boolean;
  control: LessonLeaderControl;
  saving: boolean;
  /** The text of the last refused change, shown in the sheet (the board's notice is under it). */
  error: string | null;
  onClose: () => void;
  onClosed?: () => void;
  onSave: (teacherIds: string[]) => void;
};

/** The site's cap of leaders of one lesson. */
const MAX_LEADERS = 10;

/**
 * «Управление занятием» of the developer (the site's `LessonManageSection`, 92 R8): the leaders of the lesson —
 * the first one is the primary («основной»), every leader has the same rights on the board. A teacher is added
 * from the list of all teachers, removed with the cross; each change is saved at once with the whole list. A
 * lesson left without a leader after a teacher was deleted is handed over here.
 */
export function LeadersSheet({ visible, control, saving, error, onClose, onClosed, onSave }: LeadersSheetProps) {
  const styles = useStyles();
  const { dict, m } = useI18n();
  const t = dict.schedule.board;
  const ids = control.leaders.map((leader) => leader.id);
  const candidates = control.teachers.filter((teacher) => !ids.includes(teacher.id));

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      onClosed={onClosed}
      closeLabel={m.common.actions.close}
      title={dict.planner.lessonBoard.manage.title}
      testID="lesson-leaders-sheet"
    >
      <View style={styles.content}>
        <Text variant="label">{t.leaderLabel}</Text>
        {control.leaders.length > 0 ? (
          <ListCard>
            {control.leaders.map((leader, index) => (
              <ListRow
                key={leader.id}
                title={leader.name}
                subtitle={index === 0 ? t.leaderPrimary : undefined}
                right={
                  <IconButton
                    icon="close"
                    accessibilityLabel={format(t.leaderRemove, { name: leader.name })}
                    disabled={saving}
                    onPress={() => onSave(withoutLeader(ids, leader.id))}
                    testID={`lesson-leader-remove-${leader.id}`}
                  />
                }
                divider={index < control.leaders.length - 1}
                testID={`lesson-leader-${leader.id}`}
              />
            ))}
          </ListCard>
        ) : (
          <Text variant="small" color="textMuted" testID="lesson-leaders-none">
            {t.leaderNone}
          </Text>
        )}
        {candidates.length > 0 && ids.length < MAX_LEADERS ? (
          <Select
            accessibilityLabel={t.leaderAria}
            sheetTitle={t.leaderAdd}
            options={candidates.map((teacher) => ({ value: teacher.id, label: teacher.name }))}
            value={null}
            onChange={(teacherId) => onSave(withLeader(ids, teacherId))}
            placeholder={t.leaderAdd}
            closeLabel={m.common.actions.close}
            disabled={saving}
            testID="lesson-leader-add"
          />
        ) : null}
        {saving ? (
          <Text variant="small" color="textMuted" accessibilityLiveRegion="polite">
            {t.leaderSaving}
          </Text>
        ) : error ? (
          <Text variant="small" color="redText" accessibilityRole="alert" testID="lesson-leaders-error">
            {error}
          </Text>
        ) : null}
        <Hint>
          <Text variant="small" color="textMuted">
            {t.leaderHint}
          </Text>
        </Hint>
      </View>
    </BottomSheet>
  );
}

const useStyles = makeStyles((t) => ({
  content: { gap: t.space.md },
}));

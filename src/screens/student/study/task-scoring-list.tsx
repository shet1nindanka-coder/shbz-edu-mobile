import { View } from 'react-native';

import type { TaskScoringRow } from '@/domain/exam-scores';
import { keepEnd } from '@/domain/keep-together';
import { plural, useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { Text } from '@/ui';

export type TaskScoringListProps = {
  items: readonly TaskScoringRow[];
};

/**
 * «Первичные баллы» of the exam info: a row per group of tasks — which tasks on the left, the raw points
 * one of them gives on the right, in words: testers read «4» at «№ 18 и 19» as four for both (98, 97-sync-student-shell §2.9).
 */
export function TaskScoringList({ items }: TaskScoringListProps) {
  const styles = useStyles();
  const { dict, locale } = useI18n();
  const pointsOf = (points: number) => `${points} ${plural(locale, points, dict.student.examInfo.pointsForms)}`;
  return (
    <View>
      {items.map((item, index) => (
        <View
          key={item.text}
          accessible
          accessibilityLabel={`${item.text}: ${pointsOf(item.points)}`}
          style={[styles.row, index < items.length - 1 ? styles.divider : null]}
          testID={`exam-task-${item.points}`}
        >
          <Text variant="bodyStrong" style={styles.text}>
            {keepEnd(item.text)}
          </Text>
          <Text variant="bodyStrong" tabular>
            {pointsOf(item.points)}
          </Text>
        </View>
      ))}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  row: { minHeight: t.sizes.control.lg, flexDirection: 'row', alignItems: 'center', gap: t.space.md, paddingVertical: t.space.sm },
  divider: { borderBottomWidth: t.borders.hairline, borderBottomColor: t.colors.line },
  text: { flex: 1, minWidth: 0 },
}));

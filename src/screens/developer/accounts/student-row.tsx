import { View } from 'react-native';

import type { AccountStudentRow } from '@/api/types';
import { format, useI18n } from '@/i18n';
import { studentRowTexts, type AskedFact } from '@/screens/teacher/students/asked-fact';
import { makeStyles, useTheme } from '@/theme';
import { Avatar, IconButton, ListRow } from '@/ui';

export type StudentRowProps = {
  student: AccountStudentRow;
  /** The clock of the list: «занимался вчера» counts calendar days of the device zone. */
  now: number;
  /** Another row of the list bears the same name: the caption is the login. */
  namesake: boolean;
  /** What the list was filtered by: the caption answers it (`studentRowTexts`). */
  asked: AskedFact;
  /** Hairline under the row; off on the last row of the card. */
  divider: boolean;
  /** Tap on the row: the student's card. */
  onPress: (student: AccountStudentRow) => void;
  /** The star: add to / remove from the developer's favorites. */
  onToggleFavorite: (student: AccountStudentRow) => void;
};

/**
 * A student of the accounts list (93-sync-developer C4, 94 R5; the teacher's students row pattern): the
 * avatar, the name, ONE muted caption — the first part of the shared details line («занятие сегодня в 17:00»,
 * else the homework, the unsolved count, the activity; device zone) — and on the right the star of the
 * developer's favorites. For one of two full namesakes the caption is the login: nothing else tells them apart
 * (docs/design/glass-over-paper.md §1a). The whole row opens the student's card (login, password reset and deletion live in
 * its «⋯»); the star toggles at once. A screen reader hears the login and the whole line.
 */
export function StudentRow({ student, now, namesake, asked, divider, onPress, onToggleFavorite }: StudentRowProps) {
  const styles = useStyles();
  const theme = useTheme();
  const { dict, m, locale, zone } = useI18n();
  const { caption, details } = studentRowTexts(student, { asked, namesake, now, locale, zone }, dict, m);
  const spoken = [student.name, `${dict.students.studentsManager.loginLabel}: ${student.email}`, details || null];

  // The star lies over the row, not inside it: a button in a button is invalid on the web, and a screen
  // reader reaches the two as separate controls. The row keeps an empty slot of the star's size on the right.
  return (
    <View>
      <ListRow
        left={<Avatar name={student.name} tone="neutral" />}
        title={student.name}
        subtitle={caption}
        subtitleLines={2}
        right={<View style={styles.starSlot} />}
        divider={divider}
        accessibilityLabel={spoken.filter(Boolean).join('. ')}
        accessibilityHint={dict.students.list.viewProgress}
        onPress={() => onPress(student)}
        testID={`account-student-${student.id}`}
      />
      {/* The row's own side padding (`ListRow` default inset) is where the slot ends. */}
      <View style={[styles.star, { right: theme.space.card }]} pointerEvents="box-none">
        <IconButton
          icon="star"
          variant="ghost"
          filled={student.favorite}
          tint={student.favorite ? theme.colors.yellowSolid : theme.colors.textMuted}
          accessibilityLabel={format(student.favorite ? dict.students.favorites.remove : dict.students.favorites.add, { name: student.name })}
          onPress={() => onToggleFavorite(student)}
          testID={`account-favorite-${student.id}`}
        />
      </View>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  starSlot: { width: t.sizes.iconCircle, height: t.sizes.iconCircle },
  star: { position: 'absolute', top: 0, bottom: 0, justifyContent: 'center' },
}));

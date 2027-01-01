import type { Ref } from 'react';
import { View, type ViewInstance } from 'react-native';

import type { TeacherStudentRow } from '@/api/types';
import { format, useI18n } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';
import { Avatar, IconButton, ListRow } from '@/ui';

import { studentRowTexts, type AskedFact } from './asked-fact';
import { usePanelRow } from './use-panel-row';

export type StudentRowProps = {
  student: TeacherStudentRow;
  /** «Сейчас» of the details line («занимался вчера»), in ms. */
  now: number;
  /** Tap on the row: open the student's card (a phone), or show the summary in the next panel (a tablet). */
  onPress: (student: TeacherStudentRow) => void;
  /** The star: add to / remove from the viewer's favorites. */
  onToggleFavorite: (student: TeacherStudentRow) => void;
  /** The row whose summary the panel next to the list shows (tablet). */
  selected?: boolean;
  /** Another student of the school has the same name: the caption begins with the login. */
  namesake?: boolean;
  /** His nearest lesson is with another teacher (`isOtherTeachersLesson`): the caption and the ear say so. */
  withOther?: boolean;
  /** What the list was filtered by: the caption answers it (`studentRowTexts`). */
  asked?: AskedFact;
  /** The row sits in a tablet list panel (see `usePanelRow`). */
  panel?: boolean;
  /** Hairline under the row; a `ListCard` switches it off on its last row. */
  divider?: boolean;
  /** Of the row the page scrolls to (`useChosenRow`). */
  rowRef?: Ref<ViewInstance>;
};

/**
 * One student of the list (the site's `/teacher/students` row, 30.11.2026 / 09.12.2026): the avatar, the name,
 * under it ONE muted caption — the first present part of the site's details line (lesson → homework → not
 * solved → activity, device zone; 93-sync-teacher-students §2.3 [DECISION], design doc §1a «never two facts
 * joined by «·»»), and on the right the star of the viewer's favorites. For one of two full namesakes the caption begins with the
 * login: nothing else tells them apart (95 §2.3 [DECISION]). Under a filter it is what the filter asks about. The whole row opens the card; the star toggles at once.
 * A screen reader hears the login and the whole line.
 */
export function StudentRow({ student, now, onPress, onToggleFavorite, selected = false, namesake = false, withOther = false, asked = null, panel = false, divider, rowRef }: StudentRowProps) {
  const theme = useTheme();
  const styles = useStyles();
  const { dict, m, locale, zone } = useI18n();
  const panelRow = usePanelRow();
  const { caption, details } = studentRowTexts(student, { asked, namesake, withOther, now, locale, zone }, dict, m);

  const panelProps = panel ? panelRow(selected, divider ?? true) : null;
  const inset = panelProps?.inset ?? theme.space.card;

  // The star lies over the row, not inside it: a button in a button is invalid on the web, and a screen
  // reader reaches the two as separate controls. The row keeps an empty slot of the star's size on the right.
  return (
    <View ref={rowRef} collapsable={false}>
      <ListRow
        left={<Avatar name={student.name} tone="neutral" />}
        title={student.name}
        // «Александра Крестовоздвиженская-Оболенская» beside an avatar and a star takes three; of two she was cut at the hyphen.
        titleLines={3}
        subtitle={caption}
        subtitleLines={2}
        right={<View style={styles.starSlot} />}
        selected={selected}
        divider={divider}
        {...panelProps}
        onPress={() => onPress(student)}
        accessibilityLabel={[student.name, `${dict.students.credentials.login}: ${student.email}`, details].filter(Boolean).join('. ')}
        testID={`student-open-${student.id}`}
      />
      <View style={[styles.star, { right: inset + (panel ? theme.space.sm : 0) }]} pointerEvents="box-none">
        <IconButton
          icon="star"
          variant="ghost"
          filled={student.favorite}
          tint={student.favorite ? theme.colors.yellowSolid : theme.colors.textMuted}
          accessibilityLabel={format(student.favorite ? dict.students.favorites.remove : dict.students.favorites.add, { name: student.name })}
          onPress={() => onToggleFavorite(student)}
          testID={`student-favorite-${student.id}`}
        />
      </View>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  // Of its glyph and not of its whole touch target: «занятие сегодня в 16:40, не у вас» has one line on a phone of 360, or the row would grow
  // when the schedule is read.
  starSlot: { width: t.sizes.iconCircle - t.space.md, height: t.sizes.iconCircle, marginLeft: -t.space.sm },
  star: { position: 'absolute', top: 0, bottom: 0, justifyContent: 'center' },
}));

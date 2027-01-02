// The notes over the tools (docs/spec/101-sync-contract.md §6.3): that another student's sheet is only looked at, and where one press leads from here — to
// the own sheet, to the teacher. Over the tools and not under the top islands: there «К учителю» lay on the first line of the sheet. Glass islands 44 high in
// one wrapping row, two rows at most. Never a `<Hint>`: it is the state of the sheet and the way out of it.
import { View } from 'react-native';

import { format, useI18n } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';
import { Glass, Icon, PressableScale, Text, useStatusAnnouncement, type IconName } from '@/ui';

import type { BoardNotesShown } from './board-logic';
import type { BoardSheets } from './use-board-sheets';

const useStyles = makeStyles((t) => ({
  notes: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: t.space.xs },
  island: { maxWidth: '100%' },
  inside: { flexDirection: 'row', alignItems: 'center' },
  said: { flexShrink: 1, height: t.sizes.control.md, justifyContent: 'center', paddingHorizontal: t.space.md },
  line: { width: t.borders.hairline, height: t.space.xl, backgroundColor: t.colors.line2 },
  way: { flexShrink: 1, height: t.sizes.control.md, flexDirection: 'row', alignItems: 'center', gap: t.space.xxs, paddingHorizontal: t.space.md, borderRadius: t.radii.full },
  pressed: { opacity: 0.6 },
  words: { flexShrink: 1 },
}));

/** One press leads somewhere: the words, and an arrow after them or the eye of following before them. */
function Way({ words, spoken, before, onPress, testID }: { words: string; spoken?: string; before?: IconName; onPress: () => void; testID: string }) {
  const styles = useStyles();
  const theme = useTheme();
  const { sm } = theme.sizes.icon;
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={spoken ?? words} onPress={onPress} style={styles.way} pressedStyle={styles.pressed} testID={testID}>
      {before ? <Icon name={before} size={sm} color="textStrong" /> : null}
      <Text variant="captionStrong" color="textStrong" numberOfLines={1} style={styles.words}>
        {words}
      </Text>
      {before ? null : <Icon name="forward" size={sm} color="textStrong" />}
    </PressableScale>
  );
}

export type BoardNotesProps = {
  /** What is to be said (`boardNotes`). */
  shown: BoardNotesShown;
  sheets: BoardSheets;
  /** The most the row takes (`notesWidth`). */
  maxWidth: number;
};

export function BoardNotes({ shown, sheets, maxWidth }: BoardNotesProps) {
  const styles = useStyles();
  const { dict } = useI18n();
  const { follow, sheets: t } = dict.whiteboard;
  // Once, as he comes to it: from one such sheet to the next it is the same sentence.
  useStatusAnnouncement(shown.watchOnly ? t.watchOnly : null);
  const mine = shown.mine ? <Way words={t.mine} onPress={sheets.goMine} testID="board-note-mine" /> : null;
  const at = sheets.teacher?.page ?? 0;
  const where = sheets.names ? format(t.teacherAt, { name: sheets.names[at] ?? '' }) : format(follow.teacherAt, { n: at + 1 });
  return (
    <View pointerEvents="box-none" style={[styles.notes, { maxWidth }]} testID="board-notes">
      {shown.watchOnly ? (
        <Glass variant="regular" interactive={shown.together && shown.mine} style={styles.island} contentStyle={styles.inside}>
          <View style={styles.said} testID="board-note-watch">
            <Text variant="captionStrong" color="label" numberOfLines={1}>
              {t.watchOnly}
            </Text>
          </View>
          {shown.together && mine ? (
            <>
              <View style={styles.line} />
              {mine}
            </>
          ) : null}
        </Glass>
      ) : null}
      {mine && !shown.together ? (
        <Glass variant="regular" interactive style={styles.island}>
          {mine}
        </Glass>
      ) : null}
      {shown.teacher ? (
        <Glass variant="regular" interactive style={styles.island}>
          {shown.teacher === 'at' ? (
            <Way words={where} spoken={`${where}. ${follow.go}`} onPress={sheets.toggleTeacher} testID="board-to-teacher" />
          ) : (
            <Way words={follow.goShort} spoken={sheets.teacher?.here === false ? `${where}. ${follow.go}` : follow.off} before="eye" onPress={sheets.toggleTeacher} testID="board-to-teacher" />
          )}
        </Glass>
      ) : null}
    </View>
  );
}

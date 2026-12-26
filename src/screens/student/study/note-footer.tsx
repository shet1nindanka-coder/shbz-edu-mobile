import { View } from 'react-native';

import { isCharCounterVisible } from '@/domain/char-counter';
import { useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { CharCounter, Text } from '@/ui';

import type { NoteStatus } from './note-model';

export type NoteFooterProps = {
  /** The text of the field. */
  text: string;
  maxLength: number;
  status: NoteStatus;
  /** Of the save state. */
  testID: string;
};

/**
 * The line under a question of the student, on the number screen and in a homework card (97-sync-student-shell §2.7). An empty
 * field says by its placeholder what it is and who reads it; once there is text, «Учитель видит этот вопрос» says it here — a
 * consequence, not a hint. On the right the counter (from 80 % of the limit) and the save state, which a later visit finds too:
 * «Сохранено» that was gone after a return left the student guessing whether the question had arrived. The line is there always and
 * always one caption high, so nothing jumps when the note is saved.
 */
export function NoteFooter({ text, maxLength, status, testID }: NoteFooterProps) {
  const styles = useStyles();
  const { dict, m } = useI18n();
  const t = dict.student.numberCard;
  // Not saved yet: a longer phrase that matters more, it takes the row.
  const waiting = status === 'queued' || status === 'retrying';
  const state = !status ? null : status === 'saving' ? t.saving : status === 'saved' ? t.saved : status === 'queued' ? m.student.note.queued : m.student.note.retrying;
  const owner = text.length > 0 && !waiting ? m.student.note.seen : null;
  return (
    <View style={styles.row}>
      <Text variant="caption" color="textMuted" numberOfLines={1} accessibilityElementsHidden={!owner} importantForAccessibility={owner ? 'auto' : 'no'} style={styles.owner}>
        {/* An empty line keeps its height, at any size of the OS font. */}
        {owner ?? '\u00a0'}
      </Text>
      {isCharCounterVisible(text.length, maxLength) ? <CharCounter length={text.length} max={maxLength} /> : null}
      {state ? (
        <Text variant="captionMedium" color={waiting ? 'label' : 'textMuted'} accessibilityLiveRegion="polite" testID={testID}>
          {state}
        </Text>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  // The line stands in the bottom padding of the card, as on the site: an empty one leaves no hole under the field.
  row: { flexDirection: 'row', alignItems: 'center', gap: t.space.sm, marginBottom: -t.space.sm },
  owner: { flex: 1, minWidth: 0 },
}));

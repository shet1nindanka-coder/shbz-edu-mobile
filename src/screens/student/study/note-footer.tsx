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
  /** Who reads the text: «Учитель видит этот вопрос» by itself; null — it is not known yet, and the line says nothing. */
  owner?: string | null;
  /** Of the save state. */
  testID: string;
};

/**
 * The line under a question of the student, on the number screen and in a homework card (97-sync-student-shell §2.7). An empty
 * field says by its placeholder what it is and who reads it; once there is text, «Учитель видит этот вопрос» says it here — a
 * consequence, not a hint. On the right the counter (from 80 % of the limit) and the save state, which a later visit finds too:
 * «Сохранено» that was gone after a return left the student guessing whether the question had arrived. The line is there always, so
 * nothing jumps when the note is saved; the page of a number that no homework holds has a longer text in it (`owner`), which goes
 * on under itself beside «Сохранено» instead of being cut.
 */
export function NoteFooter({ text, maxLength, status, owner, testID }: NoteFooterProps) {
  const styles = useStyles();
  const { dict, m } = useI18n();
  const t = dict.student.numberCard;
  // Not saved yet: a longer phrase that matters more, it takes the row.
  const waiting = status === 'queued' || status === 'retrying';
  const state = !status ? null : status === 'saving' ? t.saving : status === 'saved' ? t.saved : status === 'queued' ? m.student.note.queued : m.student.note.retrying;
  const said = text.length > 0 && !waiting ? (owner === undefined ? m.student.note.seen : owner) : null;
  return (
    <View style={styles.row}>
      <Text variant="caption" color="textMuted" accessibilityElementsHidden={!said} importantForAccessibility={said ? 'auto' : 'no'} style={styles.owner} testID={`${testID}-owner`}>
        {/* An empty line keeps its height, at any size of the OS font. */}
        {said ?? '\u00a0'}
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
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: t.space.sm, marginBottom: -t.space.sm },
  owner: { flex: 1, minWidth: 0 },
}));

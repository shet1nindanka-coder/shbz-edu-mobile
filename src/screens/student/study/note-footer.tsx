import { View } from 'react-native';

import { isCharCounterVisible } from '@/domain/char-counter';
import { useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { CharCounter, Text, TextButton, useAnnounce } from '@/ui';

import { isBlankNote, type NoteStatus } from './note-model';
import type { NoteEditor } from './use-note-editor';

export type NoteFooterProps = {
  /** The text of the field. */
  text: string;
  maxLength: number;
  status: NoteStatus;
  /** Who reads the text: «Учитель видит этот вопрос» by itself; null — it is not known yet, and the line says nothing. */
  owner?: string | null;
  /** Nobody else reads it: a note, not a question. */
  own?: boolean;
  /** A text that has just been wiped out, and the way back (`useNoteEditor`). */
  undo?: Pick<NoteEditor, 'cleared' | 'restore'>;
  /** Of the save state. */
  testID: string;
};

/**
 * The line under a question of the student, on the number screen and in a homework card (97-sync-student-shell §2.7). An empty
 * field says by its placeholder what it is and who reads it; once the text is saved, «Учитель видит этот вопрос» says it here — a
 * consequence, not a hint, and true only then: it stood there while one typed, without a connection and over three spaces. While he writes,
 * «Учитель увидит, когда допишешь» stands in its place and nothing on the right (102 · 5.7): a «Сохранено» there would be read as «отправлено». A question
 * that was wiped out is deleted: «Вопрос удалён · Вернуть» in the place of «Сохранено». On the right the counter (from 80 % of the limit)
 * and the save state, which a later visit finds too: «Сохранено» that was gone after a return left the student guessing whether the
 * question had arrived. The line is there always, so nothing jumps when the note is saved; the page of a number that no homework holds
 * has a longer text in it (`owner`), which goes on under itself beside «Сохранено» instead of being cut.
 */
export function NoteFooter({ text, maxLength, status, owner, own = false, undo, testID }: NoteFooterProps) {
  const styles = useStyles();
  const { dict, m } = useI18n();
  const t = dict.student.numberCard;
  // Not saved yet: a longer phrase that matters more, it takes the row.
  const waiting = status === 'queued' || status === 'retrying';
  const state = !status || status === 'draft' ? null : status === 'saving' ? t.saving : status === 'saved' ? t.saved : status === 'queued' ? m.student.note.queued : m.student.note.retrying;
  const seen = own ? !waiting && status !== 'draft' : status === 'saved';
  const said = isBlankNote(text) ? null : status === 'draft' && !own ? m.student.note.draft : seen ? (owner === undefined ? m.student.note.seen : owner) : null;
  const undone = undo && undo.cleared !== null && isBlankNote(text) && status !== 'saving' ? undo : null;
  const deleted = undone ? (own ? m.student.note.ownCleared : m.student.note.cleared) : null;
  // iOS has no live regions, and there is something to do about it.
  useAnnounce(deleted);
  return (
    <View style={styles.row}>
      <Text variant="caption" color="textMuted" accessibilityElementsHidden={!said} importantForAccessibility={said ? 'auto' : 'no'} style={styles.owner} testID={`${testID}-owner`}>
        {/* An empty line keeps its height, at any size of the OS font. */}
        {said ?? '\u00a0'}
      </Text>
      {isCharCounterVisible(text.length, maxLength) ? <CharCounter length={text.length} max={maxLength} /> : null}
      {deleted ? (
        <Text variant="captionMedium" color="label" accessibilityLiveRegion="polite" testID={testID}>
          {deleted}
        </Text>
      ) : state ? (
        <Text variant="captionMedium" color={waiting ? 'label' : 'textMuted'} accessibilityLiveRegion="polite" testID={testID}>
          {state}
        </Text>
      ) : null}
      {undone ? <TextButton label={m.student.note.undo} variant="captionMedium" onPress={undone.restore} style={styles.undo} testID={`${testID}-undo`} /> : null}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  // The line stands in the bottom padding of the card, as on the site: an empty one leaves no hole under the field.
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: t.space.sm, marginBottom: -t.space.sm },
  owner: { flex: 1, minWidth: 0 },
  // As high as a finger, and the line stays as high as it was.
  undo: {
    minHeight: t.sizes.minTouch,
    justifyContent: 'center',
    paddingHorizontal: t.space.xs,
    marginVertical: ((t.typography.captionMedium.lineHeight ?? t.space.lg) - t.sizes.minTouch) / 2,
    marginHorizontal: -t.space.xs,
  },
}));

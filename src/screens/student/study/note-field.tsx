import { useState } from 'react';
import { View } from 'react-native';

import { RetryWaitLine } from '@/components/retry-wait';
import { format, useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { Notice, TextArea, TextButton } from '@/ui';

import { AskTeacherRow } from './ask-teacher-row';
import { NoteFooter } from './note-footer';
import { NOTE_MAX_LENGTH, isUntouchedNote } from './note-model';
import { useNoteEditor } from './use-note-editor';

export type NoteFieldProps = {
  homeworkNumberId: string;
  /** Recorded spelling of the problem number, for the accessible name. */
  number: string;
  /** The note the server has ("" when none). */
  serverNote: string;
  /** The teacher reads it: the number stands in a homework of the student. Null — not known yet. */
  reaches: boolean | null;
  /** It is a number of the lesson that is on: there the teacher can be asked. */
  atLesson?: boolean;
  /** He has pressed «Спросить учителя», or written in the field, on this visit. */
  open: boolean;
  onOpen: () => void;
  /** The field got the focus: the screen scrolls it above the keyboard. */
  onFocus?: () => void;
};

/**
 * The student's question to the teacher — the site's personal note (02 S3, §4.7): a two-line sticker, 240 characters at most,
 * saved by itself: on the phone at every pause, and sent when he has finished — on blur, when the screen or the app goes away (`useNoteEditor`).
 * Clearing the text deletes the note, and «Вернуть» brings it back. The field has one name: the placeholder while it is empty, «Учитель видит
 * этот вопрос» under it (`NoteFooter`) once its text is saved.
 * A question is a row, «Спросить учителя», until it is pressed or something is written, as on the card of the number in its homework: right
 * under a statement an empty box was taken for the place of the answer, here as there (Глеб, round 8).
 * A number that stands in no homework has a note that nobody else reads, and that is sent at every pause: the field says so before a word is
 * typed, and under what has been written — at the lesson that is on also where to ask instead.
 * Mount it with `key={homeworkNumberId}`: the draft belongs to one problem.
 */
export function NoteField({ homeworkNumberId, number, serverNote, reaches, atLesson = false, open, onOpen, onFocus }: NoteFieldProps) {
  const styles = useStyles();
  const { m } = useI18n();
  const t = m.student.note;
  const own = reaches === false;
  const editor = useNoteEditor(homeworkNumberId, serverNote, t.failed, { question: !own });
  // The server's wait is the editor's own gate (a duration: a clock set back does not lengthen it), so
  // «Повторить» appears exactly when it can send.
  const wait = editor.error ? editor.waitSeconds : 0;

  const [pressed, setPressed] = useState(false);
  if (editor.disabledByServer) return null;
  if (!own && !open && isUntouchedNote(editor)) {
    return (
      <AskTeacherRow
        number={number}
        onPress={() => {
          setPressed(true);
          onOpen();
        }}
      />
    );
  }

  return (
    <View style={styles.root} testID="number-note">
      {editor.error ? (
        // The notice holds the server's text only, so its live region speaks it once; the countdown is a
        // plain line under it (a live region around a countdown makes TalkBack read every tick).
        <Notice
          tone="error"
          text={editor.error.message}
          action={
            // Never sent again by itself: the student decides, and only once a rate-limit wait is over.
            wait > 0 ? undefined : <TextButton label={m.common.actions.retry} tone="danger" onPress={editor.retry} testID="number-note-retry" />
          }
          testID="number-note-error"
          style={wait > 0 ? null : styles.notice}
        />
      ) : null}
      {editor.error ? <RetryWaitLine seconds={wait} testID="number-note-wait" style={styles.notice} /> : null}
      <View style={styles.field}>
        <TextArea
          variant="note"
          // The cursor goes where he has pressed. A field that stood open does not take it.
          autoFocus={pressed}
          // The counter stands in the line under the field, with the save state.
          labelAside={false}
          placeholder={own ? t.own : t.placeholder}
          value={editor.text}
          onChangeText={editor.onChangeText}
          onBlur={editor.flush}
          onFocus={onFocus}
          maxLength={NOTE_MAX_LENGTH}
          numberOfLines={2}
          accessibilityLabel={format(own ? t.ownName : t.name, { number })}
          testID="number-note-input"
        />
        <NoteFooter
          text={editor.text}
          maxLength={NOTE_MAX_LENGTH}
          status={editor.status}
          own={own}
          undo={editor}
          owner={reaches === null ? null : !own ? t.seen : atLesson ? t.askAtLesson : t.notSeen}
          testID="number-note-status"
        />
      </View>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  root: { gap: t.space.xs },
  notice: { marginBottom: t.space.sm },
  field: { gap: t.space.xxs },
}));

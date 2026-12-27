import { useRef, useState } from 'react';
import { View, type TextInputInstance } from 'react-native';

import type { TeacherHomeworkAssignment } from '@/api/types';
import { AiByNoteOnly } from '@/components/ai-by-note-only';
import { TileGrid } from '@/components/numbers';
import { MAX_TEACHER_NOTE_LENGTH } from '@/domain/lesson-plan';
import { format, useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { BottomSheet, Button, Notice, NumberTile, Text, TextArea, TextButton, useStatusAnnouncement } from '@/ui';

import { isLockedNumber, toggleRemoval, wishedRemovals } from './ai-edit-logic';
import type { HomeworkAiEditState } from './use-homework-ai-edit';

export type HomeworkAiEditSheetProps = {
  visible: boolean;
  /** The homework's label: the sheet says which one it changes. */
  title: string;
  /** Its numbers are the tiles over the field. */
  assignment: TeacherHomeworkAssignment;
  /** The AI may not read about this student: it goes by the wish alone, and an empty one is asked for (100 §6.5). */
  byNoteOnly: boolean;
  state: HomeworkAiEditState;
  onClose: () => void;
};

/** Forty numbers must not push the field out of sight. */
const TILES_SHOWN = 12;

/**
 * The form of «Изменить с ИИ» (the site's `HomeworkAiEdit` form): what to change, in words. The sheet lies over the homework,
 * so its numbers stand over the field, whole: a press writes «убери 010205» into the wish, one more press takes it out. A
 * number the student has worked on stays in the homework whatever is asked: its tile is pale, and a press on it says why. Topics are not chosen — the AI
 * takes the homework's own topics and those named in the request. The change is applied at once and the student is notified: that is a
 * consequence and stands under the field with the hints off, too (100 §1 O15).
 */
export function HomeworkAiEditSheet({ visible, title, assignment, byNoteOnly, state, onClose }: HomeworkAiEditSheetProps) {
  const styles = useStyles();
  const { dict, m } = useI18n();
  const t = dict.students.review.aiEdit;
  const mt = m.teacher.aiEdit;
  const field = useRef<TextInputInstance>(null);
  const [instruction, setInstruction] = useState('');
  const asksWish = byNoteOnly && instruction.trim() === '' && !state.submitting;
  const [allTiles, setAllTiles] = useState(false);
  /** The pale tile that was pressed last: why it cannot be taken away is said under the tiles. */
  const [asked, setAsked] = useState<string | null>(null);
  const askedWhy = asked === null ? null : format(mt.reasons.locked, { n: asked });
  useStatusAnnouncement(askedWhy);
  const wished = wishedRemovals(instruction);
  const tiles = allTiles ? assignment.numbers : assignment.numbers.slice(0, TILES_SHOWN);

  const write = (value: string) => {
    setInstruction(value);
    setAsked(null);
    if (state.error) state.dismissError();
  };

  const close = () => {
    if (state.submitting) return;
    state.dismissError();
    setAsked(null);
    onClose();
  };

  const send = async () => {
    if (await state.submit(instruction)) {
      setInstruction('');
      onClose();
    }
  };

  return (
    <BottomSheet
      visible={visible}
      onClose={close}
      closeLabel={m.common.actions.close}
      title={t.open}
      dismissible={!state.submitting}
      testID="homework-ai-edit-sheet"
      footer={
        <Button
          label={state.submitting ? t.submitting : asksWish ? m.common.actions.writeWish : t.submit}
          leftIcon={asksWish ? 'edit' : 'sparkles'}
          variant="dark"
          size="lg"
          fullWidth
          loading={state.submitting}
          disabled={state.submitting}
          onPress={() => (asksWish ? field.current?.focus() : void send())}
          testID="homework-ai-edit-submit"
        />
      }
    >
      <View style={styles.form}>
        <Text variant="small" color="textMuted" numberOfLines={2}>
          {title}
        </Text>
        <View style={styles.tiles}>
          <TileGrid>
            {tiles.map((number) => {
              const locked = isLockedNumber(assignment, number);
              return (
                <NumberTile
                  key={number.homeworkNumberId}
                  label={number.number}
                  status={number.status}
                  current={!locked && wished.includes(number.number)}
                  onPress={state.submitting ? undefined : locked ? () => setAsked(number.number) : () => write(toggleRemoval(instruction, number.number, mt.remove))}
                  accessibilityLabel={format(locked ? mt.tileLocked : mt.tileRemove, { n: number.number })}
                  testID={`homework-ai-edit-tile-${number.number}`}
                  style={locked ? styles.locked : null}
                />
              );
            })}
          </TileGrid>
          {askedWhy ? (
            <Text variant="small" color="textMuted" testID="homework-ai-edit-locked">
              {askedWhy}
            </Text>
          ) : null}
          {assignment.numbers.length > tiles.length ? (
            <TextButton label={m.common.actions.showMore} onPress={() => setAllTiles(true)} testID="homework-ai-edit-more" style={styles.more} />
          ) : null}
        </View>
        <View style={styles.wish}>
          {byNoteOnly ? <AiByNoteOnly testID="homework-ai-edit-by-note" /> : null}
          <TextArea
            ref={field}
            label={mt.label}
            value={instruction}
            placeholder={t.instructionPlaceholder}
            maxLength={MAX_TEACHER_NOTE_LENGTH}
            onChangeText={write}
            disabled={state.submitting}
            testID="homework-ai-edit-instruction"
          />
        </View>
        {state.error ? <Notice tone="error" text={state.error} testID="homework-ai-edit-error" /> : null}
        <Text variant="small" color="textMuted" testID="homework-ai-edit-note">
          {t.note}
        </Text>
      </View>
    </BottomSheet>
  );
}

const useStyles = makeStyles((t) => ({
  form: { gap: t.space.field },
  tiles: { gap: t.space.xs },
  wish: { gap: t.space.sm },
  locked: { opacity: 0.45 },
  more: { alignSelf: 'flex-start' },
}));

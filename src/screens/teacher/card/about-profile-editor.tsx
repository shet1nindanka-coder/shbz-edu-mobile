import type { RefObject } from 'react';
import { View, type TextInputInstance, type ViewInstance } from 'react-native';

import { isCharCounterVisible } from '@/domain/char-counter';
import { keepDashes } from '@/domain/keep-together';
import { useI18n } from '@/i18n';
import { useHintsEnabled } from '@/providers';
import { makeStyles } from '@/theme';
import { Card, CharCounter, Select, Text, TextArea, useStatusAnnouncement } from '@/ui';

import { keepTail } from '../facts-line';
import { speedOptions, type ProfileFieldState } from './about-logic';
import type { ProfileEditor } from './use-profile-editor';

export type AboutProfileEditorProps = {
  /** What is typed and what has become of it (`useProfileEditor`), kept by the page. */
  editor: ProfileEditor;
  /** Keep the note in sight when the window changes (`useNoteInSight`). */
  cardRef: RefObject<ViewInstance | null>;
  noteRef: RefObject<TextInputInstance | null>;
  onNoteFocus: () => void;
  onNoteBlur: () => void;
  onNoteChange: () => void;
  onNoteSelect: (selection: { start: number; end: number }) => void;
};

/** The site's limit of the note (`setStudentAiProfileAction`). */
const AI_NOTE_MAX = 300;

/**
 * «Заметка и скорость» (the site's `StudentAiProfileEditor` on «Об ученике»): hints for the AI selection that
 * any teacher sets. The card has no title: its fields say themselves what they are, the name is spoken (98 §3.7). Both save themselves,
 * the note while it is being typed (`useProfileEditor`). What has become of it stands beside the name of the field it is about —
 * «Сохранено» in the corner over the speed was not taken for the note — in the line of the name, so nothing moves; a refusal
 * of the server is under the field.
 */
export function AboutProfileEditor({ editor, cardRef, noteRef, onNoteFocus, onNoteBlur, onNoteChange, onNoteSelect }: AboutProfileEditorProps) {
  const styles = useStyles();
  const { dict, m } = useI18n();
  const hintsOn = useHintsEnabled();
  const t = dict.students.aiProfile;
  const about = dict.students.about.notes;
  const { note } = editor;

  return (
    <Card accessibilityLabel={about.title} testID="about-profile">
      <View ref={cardRef} collapsable={false} style={styles.body}>
        <View style={styles.field}>
          <View style={styles.name}>
            <Text variant="label" style={styles.nameText}>
              {t.speed}
            </Text>
            <SaveState state={editor.speed.state} of={t.speed} testID="about-profile-speed-state" />
          </View>
          <Select
            accessibilityLabel={t.speedAria}
            sheetTitle={t.speed}
            options={speedOptions(t, { slow: m.planner.lessonNew.speedSlow, fast: m.planner.lessonNew.speedFast })}
            value={editor.speed.value === null ? '' : String(editor.speed.value)}
            placeholder={t.speedNotSet}
            closeLabel={m.common.actions.close}
            size="sm"
            error={editor.speed.error}
            // The site's tooltip of the speed label (17.12, a ui-hint): hidden with hints off.
            helper={hintsOn ? keepDashes(dict.planner.lessonCreateForm.speedHint) : undefined}
            onChange={(next) => editor.speed.change(next ? Number(next) : null)}
            testID="about-profile-speed"
          />
        </View>
        {/* Multi-line, so a note of up to 300 characters (and the placeholder) is read whole on a phone; the
            return key still ends it, as the site's one-line field. */}
        <TextArea
          ref={noteRef}
          label={t.aiNote}
          labelAside={
            <View style={styles.aside}>
              {isCharCounterVisible(note.value.length, AI_NOTE_MAX) ? <CharCounter length={note.value.length} max={AI_NOTE_MAX} /> : null}
              <SaveState state={note.state} of={t.aiNote} testID="about-profile-status" />
            </View>
          }
          value={note.value}
          placeholder={t.aiNotePlaceholder}
          maxLength={AI_NOTE_MAX}
          onChangeText={(text) => {
            onNoteChange();
            note.change(text);
          }}
          onSelectionChange={(event) => onNoteSelect(event.nativeEvent.selection)}
          onFocus={onNoteFocus}
          onBlur={() => {
            onNoteBlur();
            note.flush();
          }}
          error={note.error}
          returnKeyType="done"
          submitBehavior="blurAndSubmit"
          testID="about-profile-note"
        />
        {/* Who reads the note is a consequence, not a hint: it stays with the hints off (98 O10). */}
        <Text variant="small" color="textMuted" testID="about-profile-visibility">
          {keepTail(about.visibility, 2)}
        </Text>
      </View>
    </Card>
  );
}

/** «Сохраняем…», «Сохранено», «Сохраним при подключении»: one line at the right end of the name. */
function SaveState({ state, of, testID }: { state: ProfileFieldState | null; of: string; testID: string }) {
  const styles = useStyles();
  const { m } = useI18n();
  const words = state ? m.common.noteState[state] : null;
  // The focus is in the field: what has become of the text is said, with the name of the field it is about.
  useStatusAnnouncement(words && state !== 'saving' ? `${of}: ${words}` : null);
  if (!words) return null;
  return (
    <Text
      variant="captionMedium"
      color={state === 'saved' ? 'greenText' : state === 'saving' ? 'textMuted' : 'label'}
      numberOfLines={1}
      accessibilityRole={state === 'saving' ? undefined : 'alert'}
      style={styles.state}
      testID={testID}
    >
      {words}
    </Text>
  );
}

const useStyles = makeStyles((t) => ({
  body: { gap: t.space.field },
  field: { gap: t.space.xxs },
  name: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: t.space.md },
  nameText: { flexShrink: 0 },
  aside: { flexShrink: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: t.space.sm },
  state: { flexShrink: 1 },
}));

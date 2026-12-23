import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';

import { errorText, isNetworkError, qk, useApi } from '@/api';
import type { AiProfileRequest } from '@/api/types';
import { keepDashes } from '@/domain/keep-together';
import { useI18n } from '@/i18n';
import { useHintsEnabled } from '@/providers';
import { makeStyles } from '@/theme';
import { Card, Select, Text, TextArea, TextButton } from '@/ui';

import { aiNoteValue, speedOptions } from './about-logic';

export type AboutProfileEditorProps = {
  studentId: string;
  speed: number | null;
  aiNote: string | null;
};

/** The site's limit of the note (`setStudentAiProfileAction`). */
const AI_NOTE_MAX = 300;
const FLASH_MS = 2200;

/**
 * «Заметка и скорость» (the site's `StudentAiProfileEditor` on «Об ученике»): hints for the AI selection that
 * any teacher sets. The speed saves on choice, the note when the field loses focus; a short «Сохранено» /
 * «Ошибка» answers each save. The note is remembered as saved only after a success — otherwise the next blur
 * would think there is nothing to send while the server does not have the text. A save that did not reach the
 * server leaves its message under the fields, with «Повторить», until a save succeeds: a flash of two seconds would
 * be missed, and what was typed would be lost (95 §2.6 item 4).
 */
export function AboutProfileEditor({ studentId, speed, aiNote }: AboutProfileEditorProps) {
  const styles = useStyles();
  const api = useApi();
  const queryClient = useQueryClient();
  const { dict, m } = useI18n();
  const hintsOn = useHintsEnabled();
  const t = dict.students.aiProfile;
  const common = dict.planner.common;
  const about = dict.students.about.notes;

  const [currentSpeed, setCurrentSpeed] = useState(speed ? String(speed) : '');
  const [note, setNote] = useState(aiNote ?? '');
  const lastSavedNote = useRef(aiNote ?? '');
  const [flash, setFlash] = useState<'saved' | 'error' | null>(null);
  /** The last save did not reach the server: why. */
  const [lost, setLost] = useState<string | null>(null);
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (flashTimer.current) clearTimeout(flashTimer.current);
    },
    [],
  );

  const showFlash = (next: 'saved' | 'error') => {
    setFlash(next);
    if (flashTimer.current) clearTimeout(flashTimer.current);
    flashTimer.current = setTimeout(() => setFlash(null), FLASH_MS);
  };

  const save = useMutation({
    mutationFn: (input: AiProfileRequest) => api.teacherStudents.setStudentAiProfile(studentId, input),
    onSuccess: (result) => {
      lastSavedNote.current = result.aiNote ?? '';
      setLost(null);
      showFlash('saved');
      void queryClient.invalidateQueries({
        queryKey: qk('teacherStudents', 'getStudentOverview', studentId),
      });
    },
    onError: (error) => {
      if (isNetworkError(error)) {
        setLost(errorText(error, dict.connection.offlineAny));
        return;
      }
      // A refusal of the server: there is nothing to repeat as it is.
      setLost(null);
      showFlash('error');
    },
  });

  const send = (nextSpeed: string, nextNote: string) => {
    save.mutate({
      speed: nextSpeed ? Number(nextSpeed) : null,
      aiNote: aiNoteValue(nextNote),
    });
  };

  const status = save.isPending ? common.saving : flash === 'saved' ? common.saved : flash === 'error' ? common.error : '';

  return (
    <Card testID="about-profile">
      <View style={styles.body}>
        {/* The answer of a save stands opposite the title: it comes and goes without moving a field. */}
        <View style={styles.head}>
          <Text variant="sectionTitle" accessibilityRole="header" style={styles.title}>
            {about.title}
          </Text>
          <Text variant="captionMedium" color={flash === 'error' ? 'redText' : 'greenText'} accessibilityLiveRegion="polite" testID="about-profile-status">
            {status}
          </Text>
        </View>
        <Select
          label={t.speed}
          accessibilityLabel={t.speedAria}
          options={speedOptions(t)}
          value={currentSpeed}
          placeholder={t.speedNotSet}
          closeLabel={m.common.actions.close}
          size="sm"
          // The site's tooltip of the speed label (17.12, a ui-hint): hidden with hints off.
          helper={hintsOn ? keepDashes(dict.planner.lessonCreateForm.speedHint) : undefined}
          onChange={(next) => {
            setCurrentSpeed(next);
            send(next, note);
          }}
          testID="about-profile-speed"
        />
        {/* Multi-line, so a note of up to 300 characters (and the placeholder) is read whole on a phone; the
            return key still ends it and saves, as the site's one-line field. */}
        <TextArea
          label={t.aiNote}
          value={note}
          placeholder={t.aiNotePlaceholder}
          maxLength={AI_NOTE_MAX}
          onChangeText={setNote}
          onBlur={() => {
            if (note !== lastSavedNote.current) send(currentSpeed, note);
          }}
          returnKeyType="done"
          submitBehavior="blurAndSubmit"
          testID="about-profile-note"
        />
        {lost ? (
          <View style={styles.lost} accessibilityRole="alert" testID="about-profile-lost">
            <Text variant="small" color="dangerText" style={styles.lostText}>
              {lost}
            </Text>
            <TextButton label={m.common.actions.retry} disabled={save.isPending} onPress={() => send(currentSpeed, note)} testID="about-profile-retry" />
          </View>
        ) : null}
        {/* Who reads the note is a consequence, not a hint: it stays with the hints off (98 O10). */}
        <Text variant="small" color="textMuted" testID="about-profile-visibility">
          {about.visibility}
        </Text>
      </View>
    </Card>
  );
}

const useStyles = makeStyles((t) => ({
  body: { gap: t.space.field },
  head: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: t.space.md },
  title: { flexShrink: 1 },
  lost: { flexDirection: 'row', alignItems: 'center', gap: t.space.md },
  lostText: { flex: 1, minWidth: 0 },
}));

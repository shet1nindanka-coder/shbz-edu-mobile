import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';

import { qk, useApi } from '@/api';
import type { AiProfileRequest } from '@/api/types';
import { useI18n } from '@/i18n';
import { Hint, useHintsEnabled } from '@/providers';
import { makeStyles } from '@/theme';
import { Card, Select, Text, TextArea } from '@/ui';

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
 * would think there is nothing to send while the server does not have the text.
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
      showFlash('saved');
      void queryClient.invalidateQueries({
        queryKey: qk('teacherStudents', 'getStudentOverview', studentId),
      });
    },
    onError: () => showFlash('error'),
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
        <Text variant="sectionTitle" accessibilityRole="header">
          {about.title}
        </Text>
        <Select
          label={t.speed}
          accessibilityLabel={t.speedAria}
          options={speedOptions(t)}
          value={currentSpeed}
          placeholder={t.speedNotSet}
          closeLabel={m.common.actions.close}
          size="sm"
          // The site's tooltip of the speed label (17.12, a ui-hint): hidden with hints off.
          helper={hintsOn ? dict.planner.lessonCreateForm.speedHint : undefined}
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
        <Text
          variant="captionMedium"
          color={flash === 'error' ? 'redText' : 'greenText'}
          accessibilityLiveRegion="polite"
          style={status ? undefined : styles.hidden}
          testID="about-profile-status"
        >
          {status || ' '}
        </Text>
        <Hint>
          <Text variant="small" color="textMuted">
            {about.hint}
          </Text>
        </Hint>
      </View>
    </Card>
  );
}

const useStyles = makeStyles((t) => ({
  body: { gap: t.space.field },
  hidden: { opacity: 0 },
}));

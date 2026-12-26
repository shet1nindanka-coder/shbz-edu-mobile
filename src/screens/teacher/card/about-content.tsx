import type { RefObject } from 'react';
import { View, type ScrollViewInstance } from 'react-native';

import type { StudentOverviewResponse } from '@/api/types';
import { useI18n } from '@/i18n';
import { useAppNavigation } from '@/navigation';
import { Hint, useHintsEnabled } from '@/providers';
import { makeStyles, useTheme } from '@/theme';
import { Button, EmptyState, Text } from '@/ui';

import { AboutFacts } from './about-facts';
import { AboutPortrait } from './about-portrait';
import { AboutProfileEditor } from './about-profile-editor';
import { handAssignTopic } from './assign-topic';
import { useNoteInSight } from './use-note-in-sight';
import { useProfileEditor } from './use-profile-editor';

export type AboutContentProps = {
  studentId: string;
  data: StudentOverviewResponse;
  homeworkNames: ReadonlyMap<number, string>;
  now: number;
  /** The scroller of the page: a note that is being written is kept in sight when the window changes. */
  scrollRef: RefObject<ScrollViewInstance | null>;
};

/**
 * What «Сводка» shows once the student is read: the portrait, the facts, the note. The note lives here and not in its card: on a tablet
 * the card ends the second column, in a narrower window it is the last of one column — another place, where it is mounted anew.
 */
export function AboutContent({ studentId, data, homeworkNames, now, scrollRef }: AboutContentProps) {
  const styles = useStyles();
  const theme = useTheme();
  const navigation = useAppNavigation();
  const hintsOn = useHintsEnabled();
  const { dict } = useI18n();
  const t = dict.students.about;
  const profile = useProfileEditor(studentId, { speed: data.speed, aiNote: data.aiNote }, dict.planner.common.error);
  const { cardRef, inputRef, onFocus, onBlur, onChange, onSelect } = useNoteInSight(scrollRef);

  const editor = <AboutProfileEditor editor={profile} cardRef={cardRef} noteRef={inputRef} onNoteFocus={onFocus} onNoteBlur={onBlur} onNoteChange={onChange} onNoteSelect={onSelect} />;
  // On a tablet the note ends the second column of the facts; with no facts yet it is a card of its own there too.
  const editorInColumn = theme.tablet && !data.overview.isEmpty;
  return (
    <View style={styles.stack}>
      {/* The site's rule (93 §2.7.2): a portrait only once there are facts of work to write about, and only
          with the AI on or a summary already written; the portrait keeps its own state (requested once per
          opening). */}
      {data.overview.hasWorkFacts && (data.aiAvailable || data.portrait.portrait) ? (
        <AboutPortrait studentId={studentId} portrait={data.portrait} needsRefresh={data.portraitNeedsRefresh} />
      ) : null}
      {data.overview.isEmpty ? (
        // A new student: where to start (owner 09.12.2026) — issue homework or compose a lesson.
        <EmptyState
          title={t.emptyTitle}
          hint={hintsOn ? t.emptyHint : undefined}
          action={
            <View style={styles.emptyActions}>
              <Button
                label={t.emptyAssign}
                leftIcon="send"
                onPress={() => navigation.replace({ screen: 'teacher.student.assign', studentId })}
                testID="about-empty-assign"
              />
              <Button
                label={t.emptyCompose}
                leftIcon="plus"
                variant="outline"
                onPress={() => navigation.open({ screen: 'planner.lessonNew', studentId })}
                testID="about-empty-compose"
              />
            </View>
          }
          testID="about-empty"
        />
      ) : (
        <AboutFacts
          overview={data.overview}
          homeworkNames={homeworkNames}
          now={now}
          columns={theme.tablet}
          onUnsolvedTopic={(topicId) => {
            handAssignTopic(studentId, topicId);
            navigation.replace({ screen: 'teacher.student.assign', studentId });
          }}
          tail={editorInColumn ? editor : undefined}
        />
      )}
      {/* Homework issued or a lesson planned but nothing solved yet: nothing to summarise. [DECISION] 93
          §3.6.3 — not a card, a hint line (it carries no data). */}
      {!data.overview.hasWorkFacts && !data.overview.isEmpty && data.aiAvailable ? (
        <Hint>
          <Text variant="small" color="textMuted" testID="about-portrait-waiting">
            {t.portrait.waiting}
          </Text>
        </Hint>
      ) : null}
      {editorInColumn ? null : editor}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  stack: { gap: t.space.block },
  emptyActions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: t.space.md },
}));

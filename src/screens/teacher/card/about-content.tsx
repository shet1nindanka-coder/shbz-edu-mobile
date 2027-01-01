import type { RefObject } from 'react';
import { View, type ScrollViewInstance } from 'react-native';

import type { StudentOverviewResponse } from '@/api/types';
import { useI18n } from '@/i18n';
import { useAppNavigation } from '@/navigation';
import { Hint } from '@/providers';
import { makeStyles, useTheme } from '@/theme';
import { Text } from '@/ui';

import { AboutFacts } from './about-facts';
import { isNewcomer, latestChange } from './about-logic';
import { AboutNewcomer } from './about-newcomer';
import { AboutPortrait } from './about-portrait';
import { AboutProfileEditor } from './about-profile-editor';
import { handAssignTopic } from './assign-topic';
import type { AboutReads } from './use-about-reads';
import { useNoteInSight } from './use-note-in-sight';
import { useProfileEditor } from './use-profile-editor';

export type AboutContentProps = {
  studentId: string;
  data: StudentOverviewResponse;
  /** What the other pages of the card know of him. */
  reads: AboutReads;
  now: number;
  /** The scroller of the page: a note that is being written is kept in sight when the window changes. */
  scrollRef: RefObject<ScrollViewInstance | null>;
};

/**
 * What «Сводка» shows once the student is read: the portrait, the facts, the note. The note lives here and not in its card: on a tablet
 * the card ends the second column, in a narrower window it is the last of one column — another place, where it is mounted anew.
 */
export function AboutContent({ studentId, data, reads, now, scrollRef }: AboutContentProps) {
  const styles = useStyles();
  const theme = useTheme();
  const navigation = useAppNavigation();
  const { dict } = useI18n();
  const t = dict.students.about;
  const profile = useProfileEditor(studentId, { speed: data.speed, aiNote: data.aiNote }, dict.planner.common.error);
  const { cardRef, inputRef, onFocus, onBlur, onChange, onSelect } = useNoteInSight(scrollRef);

  const editor = <AboutProfileEditor editor={profile} aiConsent={data.aiConsent} cardRef={cardRef} noteRef={inputRef} onNoteFocus={onFocus} onNoteBlur={onBlur} onNoteChange={onChange} onNoteSelect={onSelect} />;
  const waiting = !data.overview.hasWorkFacts && !data.overview.isEmpty && data.aiAvailable;
  return (
    <View style={styles.stack}>
      {/* The site's rule (93 §2.7.2): a portrait only once there are facts of work to write about, and only
          with the AI on or a summary already written; the portrait keeps its own state (requested once per
          opening). `aiAvailable` is the switch and the consent of this student: without it an old summary stays to be read, and where there
          is none there is no card (100 R38). */}
      {data.overview.hasWorkFacts && (data.aiAvailable || data.portrait.portrait) ? (
        <AboutPortrait studentId={studentId} aiConsent={data.aiConsent} portrait={data.portrait} needsRefresh={data.portraitNeedsRefresh} changedAt={latestChange(data.overview)} now={now} />
      ) : null}
      {isNewcomer(data.overview, reads.lessons) ? (
        // The note ends the page of facts, on a tablet its second column; with no facts yet it is a card of its own.
        <AboutNewcomer
          studentId={studentId}
          studentName={data.student.name}
          createdAt={reads.student?.createdAt}
          lastActivityAt={data.overview.discipline.lastActivityAt}
          lessons={reads.lessons}
          assignments={reads.assignments}
          now={now}
          tail={editor}
        />
      ) : (
        <AboutFacts
          studentId={studentId}
          studentName={data.student.name}
          overview={data.overview}
          reads={reads}
          now={now}
          columns={theme.tablet}
          onUnsolvedTopic={(topicId) => {
            handAssignTopic(studentId, topicId);
            navigation.replace({ screen: 'teacher.student.assign', studentId });
          }}
          // Homework issued or a lesson planned but nothing solved yet: nothing to summarise. [DECISION] 93
          // §3.6.3 — not a card, a hint line (it carries no data).
          tail={
            <>
              {waiting ? (
                <Hint>
                  <Text variant="small" color="textMuted" testID="about-portrait-waiting">
                    {t.portrait.waiting}
                  </Text>
                </Hint>
              ) : null}
              {editor}
            </>
          }
        />
      )}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  stack: { gap: t.space.block },
}));

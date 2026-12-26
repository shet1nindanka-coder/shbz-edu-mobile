import { useQuery } from '@tanstack/react-query';
import { RefreshControl, ScrollView, View } from 'react-native';

import { qk, useApi } from '@/api';
import { useListPageStyle } from '@/components/list-page';
import { LoadFailure, loadFailureOf } from '@/components/load-failure';
import { useI18n } from '@/i18n';
import { useAppNavigation, useRefetchOnFocus } from '@/navigation';
import { Hint, useHintsEnabled } from '@/providers';
import { useNowTick } from '@/services/clock/use-now-tick';
import { usePullRefresh } from '@/services/query';
import { makeStyles, useTheme } from '@/theme';
import { Button, EmptyState, LoadingState, Text } from '@/ui';

import { AboutFacts } from './about-facts';
import { homeworkNames } from './about-logic';
import { AboutPortrait } from './about-portrait';
import { AboutProfileEditor } from './about-profile-editor';
import { CardScreen, type CardChrome } from './card-screen';
import { useStudentGone } from './use-student-gone';

export type AboutTabProps = { studentId: string; chrome: CardChrome };

/**
 * `teacher.student.about` — «Об ученике», the first and default segment of the card (the site's
 * `/teacher/students/[studentId]`, owner decision 01.12.2026): a summary for a teacher who sees the student
 * for the first time. The AI's three paragraphs on top, the four blocks of facts, then the speed and the
 * teachers' note. It fills itself; nothing here names the next numbers. A DEVELOPER opens the same tab
 * (94 R4).
 */
export function AboutTab({ studentId, chrome }: AboutTabProps) {
  const styles = useStyles();
  const listStyle = useListPageStyle();
  const theme = useTheme();
  const api = useApi();
  const navigation = useAppNavigation();
  const hintsOn = useHintsEnabled();
  const { dict, m, locale } = useI18n();
  const t = dict.students.about;
  const now = useNowTick(60_000);

  const overview = useQuery({
    queryKey: qk('teacherStudents', 'getStudentOverview', studentId),
    queryFn: () => api.teacherStudents.getStudentOverview(studentId),
  });
  useRefetchOnFocus([overview]);
  // Only for the names of the last homework: the page does not wait for it, and a homework it does not know keeps its topic.
  const homeworks = useQuery({
    queryKey: qk('teacherStudents', 'getStudentHomeworks', studentId),
    queryFn: () => api.teacherStudents.getStudentHomeworks(studentId),
  });
  useStudentGone(studentId, overview.error);
  const failure = loadFailureOf(overview);
  const { refreshing, refresh } = usePullRefresh([overview]);
  const data = overview.data;

  let content;
  if (!data) {
    content = failure ? (
      <LoadFailure query={overview} testID="about-error" />
    ) : (
      <LoadingState variant="list" count={3} accessibilityLabel={m.common.a11y.loading} testID="about-loading" />
    );
  } else {
    const editor = <AboutProfileEditor studentId={studentId} speed={data.speed} aiNote={data.aiNote} />;
    // On a tablet the note ends the second column of the facts; with no facts yet it is a card of its own there too.
    const editorInColumn = theme.tablet && !data.overview.isEmpty;
    content = (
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
            homeworkNames={homeworkNames(homeworks.data?.assignments ?? [], locale)}
            now={now}
            columns={theme.tablet}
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

  return (
    <CardScreen chrome={chrome}>
      <ScrollView
        contentContainerStyle={listStyle}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={refresh}
            tintColor={theme.colors.accentSolid}
            colors={[theme.colors.accentSolid]}
            progressBackgroundColor={theme.colors.cardBg}
          />
        }
        testID="about-scroll"
      >
        {content}
      </ScrollView>
    </CardScreen>
  );
}

const useStyles = makeStyles((t) => ({
  stack: { gap: t.space.block },
  emptyActions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: t.space.md },
}));

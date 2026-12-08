import { useQuery } from '@tanstack/react-query';
import { RefreshControl, ScrollView, View } from 'react-native';

import { qk, useApi } from '@/api';
import { LoadFailure, loadFailureOf } from '@/components/load-failure';
import { useI18n } from '@/i18n';
import { useRefetchOnFocus } from '@/navigation';
import { useNowTick } from '@/services/clock/use-now-tick';
import { usePullRefresh } from '@/services/query';
import { makeStyles, useTheme } from '@/theme';
import { EmptyState, LoadingState } from '@/ui';

import { AboutFacts } from './about-facts';
import { AboutPortrait } from './about-portrait';
import { AboutProfileEditor } from './about-profile-editor';
import { CardScreen, type CardChrome } from './card-screen';
import { useStudentGone } from './use-student-gone';

export type AboutTabProps = { studentId: string; chrome: CardChrome };

/**
 * `teacher.student.about` — «Об ученике», the first and default segment of the card (the site's
 * `/teacher/students/[studentId]`, owner decision 01.12.2026): a summary for a teacher who sees the student
 * for the first time. The AI's three paragraphs on top, the four blocks of facts, then the speed and the
 * teachers' note. It fills itself; nothing here names the next numbers.
 */
export function AboutTab({ studentId, chrome }: AboutTabProps) {
  const styles = useStyles();
  const theme = useTheme();
  const api = useApi();
  const { dict, m } = useI18n();
  const t = dict.students.about;
  const now = useNowTick(60_000);

  const overview = useQuery({
    queryKey: qk('teacherStudents', 'getStudentOverview', studentId),
    queryFn: () => api.teacherStudents.getStudentOverview(studentId),
  });
  useRefetchOnFocus([overview]);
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
    content = (
      <View style={styles.stack}>
        {/* No AI and no written summary — no card: the facts below speak for themselves (the site's rule).
            The portrait keeps its own state (requested once per opening). */}
        {!data.overview.isEmpty && (data.aiAvailable || data.portrait.portrait) ? (
          <AboutPortrait studentId={studentId} portrait={data.portrait} needsRefresh={data.portraitNeedsRefresh} />
        ) : null}
        {data.overview.isEmpty ? (
          <EmptyState title={t.emptyTitle} hint={t.emptyHint} testID="about-empty" />
        ) : (
          <AboutFacts overview={data.overview} now={now} columns={theme.tablet} />
        )}
        <AboutProfileEditor studentId={studentId} speed={data.speed} aiNote={data.aiNote} />
      </View>
    );
  }

  return (
    <CardScreen chrome={chrome}>
      <ScrollView
        contentContainerStyle={styles.content}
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
  content: {
    paddingHorizontal: t.space.gutter,
    paddingBottom: t.space.pageBottom,
  },
  stack: { gap: t.space.block },
}));

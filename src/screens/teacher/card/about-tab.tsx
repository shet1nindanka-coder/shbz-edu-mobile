import { useQuery } from '@tanstack/react-query';
import { useRef } from 'react';
import { RefreshControl, ScrollView, type ScrollViewInstance } from 'react-native';

import { qk, useApi } from '@/api';
import { useListPageStyle } from '@/components/list-page';
import { LoadFailure, loadFailureOf } from '@/components/load-failure';
import { useI18n } from '@/i18n';
import { useRefetchOnFocus } from '@/navigation';
import { useNowTick } from '@/services/clock/use-now-tick';
import { usePullRefresh } from '@/services/query';
import { useTheme } from '@/theme';
import { LoadingState } from '@/ui';

import { AboutContent } from './about-content';
import { homeworkNames } from './about-logic';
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
  const listStyle = useListPageStyle();
  const theme = useTheme();
  const api = useApi();
  const { m, locale } = useI18n();
  const scrollRef = useRef<ScrollViewInstance>(null);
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
    content = (
      <AboutContent studentId={studentId} data={data} homeworkNames={homeworkNames(homeworks.data?.assignments ?? [], locale)} now={now} scrollRef={scrollRef} />
    );
  }

  return (
    <CardScreen chrome={chrome}>
      <ScrollView
        ref={scrollRef}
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

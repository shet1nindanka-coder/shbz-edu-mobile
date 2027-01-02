import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { RefreshControl, ScrollView, View, type ScrollViewInstance } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { qk, useApi } from '@/api';
import { useListPageStyle } from '@/components/list-page';
import { LoadFailure, loadFailureOf } from '@/components/load-failure';
import { useI18n } from '@/i18n';
import { useRefetchOnFocus } from '@/navigation';
import { useNowTick } from '@/services/clock/use-now-tick';
import { usePullRefresh } from '@/services/query';
import { makeStyles, useTheme } from '@/theme';
import { LoadingState } from '@/ui';

import { ConsentLine } from '../consents/consent-line';
import { ConsentSheet } from '../consents/consent-sheet';
import { useStudentConsent } from '../consents/use-student-consent';
import { AboutContent } from './about-content';
import { CardScreen, type CardChrome } from './card-screen';
import { useAboutReads } from './use-about-reads';
import { useStudentGone } from './use-student-gone';
import { useToTop } from './use-to-top';

export type AboutTabProps = {
  studentId: string;
  chrome: CardChrome;
  /** Grows with every change of the answers about the AI made from the «⋯»: the first line says what has become of them. */
  consentChanges: number;
};

/** The longest the page waits for the line about the AI: it is the first thing on it, and coming later it would push everything down. */
const CONSENT_WAIT_MS = 2000;

/**
 * `teacher.student.about` — «Об ученике», the first and default segment of the card (the site's
 * `/teacher/students/[studentId]`, owner decision 01.12.2026): a summary for a teacher who sees the student
 * for the first time. First the line about the AI and the parent's answer (`ConsentLine`, 100 §6.1), then the AI's three paragraphs, the four blocks of facts — what a parent asks first of them (`AboutFacts`) —, then
 * the speed and the teachers' note. It fills itself; nothing here names the next numbers. A DEVELOPER opens the same tab
 * (94 R4).
 */
export function AboutTab({ studentId, chrome, consentChanges }: AboutTabProps) {
  const styles = useStyles();
  const listStyle = useListPageStyle();
  const theme = useTheme();
  const api = useApi();
  const { m } = useI18n();
  const scrollRef = useRef<ScrollViewInstance>(null);
  const now = useNowTick(60_000);

  const overview = useQuery({
    queryKey: qk('teacherStudents', 'getStudentOverview', studentId),
    queryFn: () => api.teacherStudents.getStudentOverview(studentId),
  });
  const { reads, queries } = useAboutReads(studentId);
  const consent = useStudentConsent(studentId);
  useRefetchOnFocus([overview, ...queries]);
  useStudentGone(studentId, overview.error);
  const failure = loadFailureOf(overview);
  const { refreshing, refresh } = usePullRefresh([overview, consent, ...queries]);
  const data = overview.data;
  const [messageOpen, setMessageOpen] = useState(false);
  const noConsent = consent.data === undefined && loadFailureOf(consent) !== null;

  // Both are asked for at once and come together; what was read before the page was opened is shown at once.
  const isKnown = data !== undefined && (consent.data !== undefined || noConsent);
  const [settled, setSettled] = useState(data !== undefined);
  if (!settled && isKnown) setSettled(true);
  useEffect(() => {
    if (settled) return;
    const timer = setTimeout(() => setSettled(true), CONSENT_WAIT_MS);
    return () => clearTimeout(timer);
  }, [settled]);

  const reducedMotion = useReducedMotion();
  useEffect(() => {
    if (consentChanges > 0) scrollRef.current?.scrollTo({ y: 0, animated: !reducedMotion });
  }, [consentChanges, reducedMotion]);

  useToTop(chrome.toTop, (animated) => scrollRef.current?.scrollTo({ y: 0, animated }));

  let content;
  if (!data || !settled) {
    content = failure ? (
      <LoadFailure query={overview} testID="about-error" />
    ) : (
      <LoadingState variant="list" count={3} accessibilityLabel={m.common.a11y.loading} testID="about-loading" />
    );
  } else {
    content = (
      <View style={styles.page}>
        {/* It did not come: the page works without it. */}
        {noConsent ? null : <ConsentLine consent={consent.data} now={now} onMessage={() => setMessageOpen(true)} />}
        <AboutContent studentId={studentId} data={data} reads={reads} now={now} scrollRef={scrollRef} />
      </View>
    );
  }

  return (
    <>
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
      <ConsentSheet row={messageOpen ? (consent.data ?? null) : null} now={now} leadsOn={false} onClose={() => setMessageOpen(false)} />
    </>
  );
}

const useStyles = makeStyles((t) => ({
  page: { gap: t.space.block },
}));

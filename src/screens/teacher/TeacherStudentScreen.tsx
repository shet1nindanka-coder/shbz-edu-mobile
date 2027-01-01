// The student card — `teacher.student.about`, `.review`, `.assign` and `.lessons` are ONE screen with four
// segments (docs/spec/00-unified-contract.md §3.1; docs/spec/04-teacher-students.md S3 – S6, S8;
// docs/spec/91-sync-teacher-students.md). Each segment has its own route (the site's four URLs), so
// switching uses `navigation.replace(...)`; the routes are shown without a transition.
import { useQuery } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { View } from 'react-native';

import { errorText, isNotFoundError, qk, useApi } from '@/api';
import { MoreButton } from '@/components/action-sheet';
import { LoadFailure, loadFailureOf, refreshFailureOf } from '@/components/load-failure';
import { RetryWaitLine } from '@/components/retry-wait';
import { format, useI18n } from '@/i18n';
import { useAppNavigation, useRefetchOnFocus, useScreenFocused, type ScreenParams } from '@/navigation';
import { useCurrentUser } from '@/providers';
import { useOpenCall } from '@/screens/calls/use-open-call';
import { DeletedLessonToast } from '@/screens/planner/shared/deleted-lesson';
import { useKeptForm } from '@/services/kept-forms';
import { DetailAppBar, NotFoundScreen, useBackTitle } from '@/screens/shell';
import { makeStyles, useTheme, WIDE_TABLET_MIN_WIDTH } from '@/theme';
import { BottomSheet, Button, LoadingState, Notice, Screen, Segmented, Spinner, Text, useEventAnnouncement } from '@/ui';

import { AboutTab } from './card/about-tab';
import { EMPTY_ASSIGN_FORM, assignFormOf, isAssignForm, isAssignFormEmpty } from './card/assign-logic';
import { AssignTab } from './card/assign-tab';
import type { CardChrome } from './card/card-screen';
import { LessonsTab } from './card/lessons-tab';
import { ReviewTab } from './card/review-tab';
import { StudentMenuSheet, type StudentMenuAction } from './card/student-menu-sheet';
import { useCardStar } from './card/use-card-star';
import { ConsentDialogs, type ConsentQuestion } from './consents/consent-dialogs';
import { useConsentLine } from './consents/use-consent-line';
import { useKnownWithoutAi, useStudentConsent } from './consents/use-student-consent';
import { useCardVisit } from './card/use-card-visit';
import { useKnownName } from './card/use-known-name';
import { useStudentReport } from './card/use-student-report';
import { CredentialsSheet } from './students/credentials-sheet';
import { DeleteStudentDialog } from './students/delete-student-dialog';
import { ResetPasswordSheet } from './students/reset-password-sheet';
import { useHeldCredentials } from './students/use-held-credentials';
import { useOnLeave } from './students/use-on-leave';

export type TeacherStudentSegment = 'about' | 'review' | 'assign' | 'lessons';

export type TeacherStudentScreenProps = ScreenParams['teacher.student.review'] & {
  /** Which segment the route stands for; the default segment of the card is `about` (owner decision 01.12.2026). */
  segment: TeacherStudentSegment;
};

const SCREEN = {
  about: 'teacher.student.about',
  review: 'teacher.student.review',
  assign: 'teacher.student.assign',
  lessons: 'teacher.student.lessons',
} as const;

/** The one sheet or dialog that is open; two modals are never on screen together. */
type Overlay = 'menu' | 'reset' | 'credentials' | 'delete' | { consent: ConsentQuestion };

/**
 * The student card: the header with the student's name — under it the login of a namesake and «без нейросети · проверяете вы» —, the "⋯" menu (the login, a parent call, the star, PDF reports, reset
 * password, the AI of this student and his parent's answer) and the four segments — «Сводка» (default), homework review, assigning a homework, lessons.
 * A DEVELOPER opens the same card from «Аккаунты» (`/developer/students/…`, 94 R4): his back button reads
 * «Аккаунты», and his «⋯» also deletes the student (94 R5; the dialog confirms, then the card goes back).
 * Results of the menu's actions appear as a short banner under the header: the site redirects to the students
 * list with a notice, a phone stays where the teacher is.
 */
export function TeacherStudentScreen({ studentId, segment, assignmentId }: TeacherStudentScreenProps) {
  const styles = useStyles();
  const theme = useTheme();
  const api = useApi();
  const navigation = useAppNavigation();
  const openCall = useOpenCall();
  const focused = useScreenFocused();
  const { dict, m } = useI18n();
  const t = dict.students.detail;
  const isDeveloper = useCurrentUser().role === 'DEVELOPER';
  // The row he has pressed had the name: the page is called by it from the first moment, also without a connection.
  const knownName = useKnownName(studentId);

  const card = useQuery({
    queryKey: qk('teacherStudents', 'getStudentCard', studentId),
    queryFn: () => api.teacherStudents.getStudentCard(studentId),
  });
  // On every segment: the two rows of the menu are about it (100 R13). The line itself stands on «Сводка»; the other tabs, where one checks and picks,
  // say in the header that the AI is off.
  const consent = useStudentConsent(studentId);
  const knownWithoutAi = useKnownWithoutAi(studentId);
  const consentLineOf = useConsentLine();
  // Presses on the tab that is open already.
  const [toTop, setToTop] = useState(0);
  useRefetchOnFocus([card, consent]);
  const cardFailure = loadFailureOf(card);
  // The memory of groups and places (the review, the lessons) lives for a visit; the file viewer (a photo, a PDF, the
  // report) and a lesson opened from here keep it.
  const visit = useCardVisit();
  const report = useStudentReport(studentId, visit.leavingForMoment);

  // A homework that was begun and not issued: its tab counts the numbers.
  const begun = useKeptForm(assignFormOf(studentId), { empty: EMPTY_ASSIGN_FORM, isForm: isAssignForm, isEmpty: isAssignFormEmpty }).value.selected.length;

  // The new password to pass on, until «Готово»: also of a card that was left and opened again. Of this student alone: over the card of
  // another one stood the password of a pupil just created.
  const { waiting, hold, release } = useHeldCredentials();
  const [overlay, setOverlay] = useState<Overlay | null>(waiting ? 'credentials' : null);
  // What to do once the menu has finished closing.
  const queued = useRef<StudentMenuAction | null>(null);
  // On «Сводка» the changed line is seen and has no banner: a screen reader hears it.
  const announceEvent = useEventAnnouncement();
  /** How many times the answers about the AI were changed from here: «Сводка» goes back to its first line, which says it. */
  const [consentChanges, setConsentChanges] = useState(0);
  const [notice, setNotice] = useState<{
    tone: 'success' | 'error';
    text: string;
  } | null>(null);

  // What a banner says about something pressed has been read when the card is left; a finished report waits (`report.ready`).
  const dismissReportError = report.dismissError;
  useOnLeave(() => {
    setNotice(null);
    dismissReportError();
  });

  const student = card.data?.student;
  const star = useCardStar(student ?? null, setNotice);
  // «‹ Ученики», «‹ Обзор», «‹ Звонки»: the card is opened from many places.
  const backTitle = useBackTitle();

  // Unknown, deleted or somebody else's student: indistinguishable for a teacher (04 §0.1).
  if (isNotFoundError(card.error)) return <NotFoundScreen />;

  if (!student) {
    return (
      // The width and the link of the loaded card: of the header nothing changes when the student arrives — or only the name, which no
      // page has read yet.
      <Screen testID="teacher-student-screen" header={<DetailAppBar title={knownName ?? dict.roles.STUDENT} backTitle={backTitle} />} maxWidth={theme.tablet ? 'full' : undefined}>
        {cardFailure ? (
          <LoadFailure query={card} testID="student-card-error" />
        ) : (
          <LoadingState variant="list" count={3} accessibilityLabel={m.common.a11y.loading} testID="student-card-loading" />
        )}
      </Screen>
    );
  }

  const activeCount = card.data?.activeHomeworksCount ?? 0;
  const target = { id: student.id, name: student.name, login: student.email };
  const credentials = waiting?.login === student.email ? waiting : null;

  const runQueued = () => {
    const action = queued.current;
    queued.current = null;
    if (!action) return;
    // The banner of the previous action would read as the result of this one.
    setNotice(null);
    if (action.kind === 'segment') action.run();
    else if (action.kind === 'report') report.start(action.period);
    else if (action.kind === 'parentCall') openCall(studentId);
    else if (action.kind === 'star') star.toggle();
    else if (action.kind === 'consent') setOverlay({ consent: action.question });
    else if (action.kind === 'deleteStudent') {
      // The question counts what will go: the facts of now, not of the moment the card was opened.
      void card.refetch();
      setOverlay('delete');
    }
    else setOverlay('reset');
  };

  /** Somebody else may have answered since the card was opened: the menu is drawn by what is known and asks again. */
  const openMenu = () => {
    setOverlay('menu');
    void consent.refetch();
  };

  // The header stays readable when a refresh fails: say so instead of dropping the card (not a lost connection).
  const refreshFailure = refreshFailureOf(card);
  const hasBanners = notice !== null || report.ready !== null || Boolean(report.error) || report.waitSeconds > 0 || refreshFailure !== null;

  // Two of one name are told apart by the login, on every tab.
  const login = student.namesakeLogin ?? null;
  const subtitleOf = (withoutAi: boolean) => [login, withoutAi ? m.teacher.consents.head : null].filter(Boolean).join(' · ') || undefined;

  const chrome: CardChrome = {
    toTop,
    header: (menuRow) => (
      <DetailAppBar
        title={student.name}
        subtitle={subtitleOf(consent.data?.ai === 'off')}
        subtitleRoom={consent.data === undefined && knownWithoutAi ? subtitleOf(true) : undefined}
        backTitle={backTitle}
        right={
          <>
            <MoreButton variant="glass" name={student.name} onPress={openMenu} testID="student-card-menu" />
            {/* A window of its own, declared here for the row of the segment in front. */}
            <StudentMenuSheet
              visible={overlay === 'menu'}
              student={student}
              reportsBlocked={report.blocked}
              reportsWaitSeconds={report.waitSeconds}
              consent={consent.data}
              starred={star.starred}
              canDelete={isDeveloper}
              segmentRow={menuRow}
              onClose={() => setOverlay(null)}
              onSelect={(action) => {
                queued.current = action;
                setOverlay(null);
              }}
              onClosed={runQueued}
            />
          </>
        }
        aside={
          <Segmented<TeacherStudentSegment>
            role="tab"
            // One name of a tab in every window: with «Об ученике» in a wide one and «Сводка» in its half the tabs were taken for
            // other ones. They are never cut: on a narrow phone or with a large OS font the bar scrolls.
            scrollable={!theme.tablet}
            options={[
              {
                value: 'about',
                label: t.tabAboutShort,
                // The spoken name begins with the word on the screen (WCAG 2.5.3).
                accessibilityLabel: t.tabAbout === t.tabAboutShort ? undefined : `${t.tabAboutShort}. ${t.tabAbout}`,
              },
              {
                value: 'review',
                // By what it holds, on both devices: the count is of homework, not of what is to be checked.
                label: activeCount > 0 ? format(m.teacher.card.homeworkTabCount, { n: activeCount }) : m.teacher.card.homeworkTab,
                accessibilityLabel: activeCount > 0 ? format(t.tabReviewWithCount, { n: activeCount }) : t.tabReview,
              },
              {
                value: 'assign',
                label: begun > 0 ? format(m.common.statuses.groupCount, { label: t.tabAssignShort, n: begun }) : t.tabAssignShort,
                accessibilityLabel: begun > 0 ? format(m.teacher.card.assignTabBegun, { label: t.tabAssign, n: begun }) : t.tabAssign,
              },
              { value: 'lessons', label: t.tabLessons },
            ]}
            value={segment}
            accessibilityLabel={t.tabsAria}
            onChange={(next) => {
              if (next !== segment) navigation.replace({ screen: SCREEN[next], studentId });
            }}
            onPressSelected={() => setToTop((current) => current + 1)}
            testID="student-card-segments"
          />
        }
        // The name beside the four tabs, the «⋯» and the three round buttons. An iPad held upright has less: 250 points would be left
        // of «Полина Морозова», and its tabs stand in a row under the name.
        asideMinWindow={WIDE_TABLET_MIN_WIDTH}
        testID="student-card-app-bar"
      />
    ),
    top: hasBanners ? (
      <>
        {notice ? (
          <Notice tone={notice.tone} text={notice.text} onDismiss={() => setNotice(null)} dismissLabel={m.common.actions.close} testID="student-card-notice" />
        ) : null}
        {report.ready ? (
          <Notice
            tone="success"
            text={format(m.teacher.report.ready, { title: report.ready.title })}
            // It appears without the teacher's action on this screen: VoiceOver says it, but only once the card
            // is in front again (it is set while the teacher is elsewhere and the card stays mounted).
            announcement={focused ? format(m.teacher.report.ready, { title: report.ready.title }) : null}
            onDismiss={report.dismissReady}
            dismissLabel={m.common.actions.close}
            action={
              <Button
                label={dict.planner.common.open}
                accessibilityLabel={m.teacher.report.open}
                size="sm"
                variant="outline"
                onPress={report.openReady}
                testID="student-report-ready-open"
              />
            }
            testID="student-report-ready"
          />
        ) : null}
        {report.error ? (
          <Notice tone="error" text={report.error} onDismiss={report.dismissError} dismissLabel={m.common.actions.close} testID="student-report-error" />
        ) : null}
        {/* The wait outlives a dismissed notice: the report actions stay disabled, so the reason stays on screen. */}
        <RetryWaitLine seconds={report.waitSeconds} testID="student-report-wait" />
        {refreshFailure ? <Notice tone="error" text={errorText(refreshFailure.error, m.common.errors.generic)} testID="student-card-refresh-error" /> : null}
      </>
    ) : null,
  };

  return (
    <>
      {segment === 'about' ? (
        <AboutTab studentId={studentId} chrome={chrome} consentChanges={consentChanges} />
      ) : segment === 'review' ? (
        <ReviewTab studentId={studentId} assignmentId={assignmentId} chrome={chrome} visit={visit.n} onOpenViewer={visit.leavingForMoment} />
      ) : segment === 'assign' ? (
        <AssignTab studentId={studentId} chrome={chrome} />
      ) : (
        <LessonsTab studentId={studentId} studentName={student.name} chrome={chrome} visit={visit.n} onLeavingForMoment={visit.leavingForMoment} />
      )}
      <DeletedLessonToast />

      {/* S8: generation takes seconds — a blocking indicator; the report opens when the sheet is gone.
          Leaving the card (a deep link pushes a screen over it) does not end the build: BottomSheet hides its
          window while the card is not focused and shows it again on return; a report that finishes meanwhile
          is kept and offered on the card (`report.ready`). */}
      <BottomSheet
        visible={report.pendingPeriod !== null}
        onClose={() => undefined}
        onClosed={report.onProgressClosed}
        closeLabel={m.common.actions.close}
        dismissible={false}
        showClose={false}
        testID="student-report-progress"
      >
        <View accessibilityRole="progressbar" accessibilityLabel={m.teacher.report.preparing} accessibilityLiveRegion="polite" style={styles.progress}>
          <Spinner size={theme.sizes.icon.md} color="accentSolid" />
          <Text variant="bodyStrong">{m.teacher.report.preparing}</Text>
        </View>
      </BottomSheet>

      <ResetPasswordSheet
        student={overlay === 'reset' ? target : null}
        onClose={() => setOverlay(null)}
        onDone={({ name, login = '' }, password) => {
          hold({ name, login, password, changed: true });
          setOverlay(null);
        }}
        onClosed={() => {
          if (credentials) setOverlay('credentials');
        }}
        // `404`: the sheet has re-read the card, which now answers "not found" — the shell above takes over.
        onMissing={() => setOverlay(null)}
      />

      <CredentialsSheet
        credentials={overlay === 'credentials' ? credentials : null}
        onDone={() => {
          release();
          setOverlay(null);
          if (credentials) setNotice({ tone: 'success', text: format(credentials.changed ? m.teacher.students.passwordChanged : m.teacher.students.created, { name: credentials.name }) });
        }}
      />

      <ConsentDialogs
        question={typeof overlay === 'object' && overlay !== null ? overlay.consent : null}
        consent={consent.data}
        onClose={() => setOverlay(null)}
        // The banner is the new line itself. On «Сводка» that line stands right under it: there the page goes back to its top instead of saying it twice.
        onDone={(answers) => {
          setOverlay(null);
          setConsentChanges((current) => current + 1);
          const text = consentLineOf(answers, Date.now());
          if (segment === 'about') announceEvent(text);
          else setNotice({ tone: 'success', text });
        }}
        onChanged={() => {
          setOverlay(null);
          setNotice({ tone: 'error', text: m.teacher.consents.changed });
        }}
        onMissing={() => setOverlay(null)}
      />

      {/* The developer's delete (94 R5). Done: back to «Аккаунты», whose list the dialog has invalidated. */}
      <DeleteStudentDialog
        student={overlay === 'delete' ? target : null}
        facts={card.data?.deletion ?? null}
        onClose={() => setOverlay(null)}
        onDeleted={() => {
          setOverlay(null);
          navigation.back();
        }}
        // Somebody else removed the student meanwhile: the card re-reads into «not found».
        onMissing={() => setOverlay(null)}
      />
    </>
  );
}

const useStyles = makeStyles((t) => ({
  progress: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space.md,
    paddingVertical: t.space.lg,
  },
}));

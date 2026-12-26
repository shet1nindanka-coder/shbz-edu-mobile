import { useCallback, useEffect } from 'react';
import { BackHandler } from 'react-native';

import type { ExamKind } from '@/domain/exam-kind';
import { EGE_PROFILE_MIN_PRIMARY, EGE_PROFILE_SCALE, getEgeProfileTasks, getOgeGrades, getOgeTasks } from '@/domain/exam-scores';
import { format, useI18n } from '@/i18n';
import { useAppNavigation, useScreenFocused } from '@/navigation';
import { useHintsEnabled } from '@/providers';
import { DetailAppBar, HeadingSwitch, ShellAppBar } from '@/screens/shell';
import { makeStyles, useTheme } from '@/theme';
import { Enter, Panels, Screen, Text } from '@/ui';

import { ExamSection } from './study/exam-section';
import { GradeList } from './study/grade-list';
import { ScoreScaleGrid } from './study/score-scale-grid';
import { TaskScoringList } from './study/task-scoring-list';

export type StudentInfoScreenProps = {
  /** The open exam: `?exam=oge`, ЕГЭ by default (`examParam`). */
  exam: ExamKind;
};

/**
 * `student.info` — «ЕГЭ · ОГЭ» (docs/spec/02-student-study.md S5, 98 O5): the points per task and the raw → scaled table for
 * the EGE (profile maths), the points per task and the grade ranges for the OGE — figures under a title each. Fully static:
 * the tables and texts are bundled, nothing is requested. The page title switches the exams and the open one is in the
 * address, so «back» never walks between the two.
 *
 * A tablet has it in the dock («инфа»); a phone opens it from the profile, so its "back" leads there — with the overview under
 * the profile, not this very page: «‹ Назад» of the profile came back here, and there was no way out of the two. The back
 * button of Android does the same.
 *
 * The pass threshold is the framed chip of the scale; what the frame means stands under it always, in one short line — with the
 * hints on it is the site's fuller sentence, which is part of that chip's accessible name.
 */
export function StudentInfoScreen({ exam }: StudentInfoScreenProps) {
  const styles = useStyles();
  const theme = useTheme();
  const { dict, m } = useI18n();
  const t = dict.student.examInfo;
  const info = dict.student.info;
  const threshold = EGE_PROFILE_SCALE.find((row) => row.primary === EGE_PROFILE_MIN_PRIMARY);
  const thresholdLine = threshold ? format(t.threshold, { primary: threshold.primary, secondary: threshold.secondary }) : null;
  const hints = useHintsEnabled();

  const navigation = useAppNavigation();
  const focused = useScreenFocused();
  const backToProfile = useCallback(() => {
    // This page is a tab: left as it is, it would lie under the profile.
    navigation.goHome();
    navigation.openSettings();
  }, [navigation]);
  useEffect(() => {
    if (theme.tablet || !focused) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      backToProfile();
      return true;
    });
    return () => subscription.remove();
  }, [backToProfile, focused, theme.tablet]);
  const titles = (
    <HeadingSwitch
      pages={[
        { key: 'ege', title: info.ege },
        { key: 'oge', title: info.oge },
      ]}
      active={exam}
      onSelect={(next) => navigation.replace(next === 'oge' ? { screen: 'student.info', exam: 'oge' } : { screen: 'student.info' })}
      testID="exam-switch"
    />
  );
  // «Профильный уровень»; nothing to add about the OGE in Russian. The line keeps the height of the longer text on both
  // pages, or the titles would jump under the finger that has pressed one of them.
  const meta = (exam === 'oge' ? info.ogeMeta : info.egeMeta) || undefined;
  const metaRoom = info.egeMeta.length > info.ogeMeta.length ? info.egeMeta : info.ogeMeta;

  return (
    <Screen
      testID="student-info-screen"
      scroll={!theme.tablet}
      maxWidth={theme.tablet ? 'full' : undefined}
      header={
        theme.tablet ? (
          <ShellAppBar titleNode={titles} subtitle={meta} subtitleRoom={metaRoom} />
        ) : (
          <DetailAppBar titleNode={titles} subtitle={meta} subtitleRoom={metaRoom} backTitle={m.shell.tabs.profile} onBack={backToProfile} />
        )
      }
    >
      {/* The key replays the panel's entrance when the exam changes. */}
      <Enter key={exam} duration={180} style={theme.tablet ? styles.fill : undefined}>
        {exam === 'ege' ? (
          <Panels testID="exam-panel-ege">
            <ExamSection title={t.tasksTitle} testID="exam-section-tasks">
              <TaskScoringList items={getEgeProfileTasks(t)} />
            </ExamSection>
            <ExamSection title={t.scaleTitle} testID="exam-section-scale">
              <ScoreScaleGrid rows={EGE_PROFILE_SCALE} highlightPrimary={EGE_PROFILE_MIN_PRIMARY} highlightLabel={thresholdLine ?? undefined} />
              {threshold ? (
                <Text variant="hint" color="textMuted" style={styles.hint} testID="exam-scale-threshold">
                  {hints ? thresholdLine : format(m.student.info.threshold, { primary: threshold.primary, secondary: threshold.secondary })}
                </Text>
              ) : null}
            </ExamSection>
          </Panels>
        ) : (
          <Panels testID="exam-panel-oge">
            <ExamSection title={t.tasksTitle} testID="exam-section-tasks">
              <TaskScoringList items={getOgeTasks(t)} />
            </ExamSection>
            <ExamSection title={t.gradesTitle} testID="exam-section-grades">
              <GradeList items={getOgeGrades(t)} />
            </ExamSection>
          </Panels>
        )}
      </Enter>
    </Screen>
  );
}

const useStyles = makeStyles((t) => ({
  fill: { flex: 1, minHeight: 0 },
  hint: { marginTop: t.space.md },
}));

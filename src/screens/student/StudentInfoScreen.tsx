import { useCallback, useEffect } from 'react';
import { BackHandler } from 'react-native';

import { parseExamKind } from '@/domain/exam-kind';
import { EGE_PROFILE_MIN_PRIMARY, EGE_PROFILE_SCALE, getEgeProfileTasks, getOgeGrades, getOgeTasks } from '@/domain/exam-scores';
import { keepEnd } from '@/domain/keep-together';
import { format, useI18n } from '@/i18n';
import { useAppNavigation, useScreenFocused } from '@/navigation';
import { useHintsEnabled } from '@/providers';
import { DetailAppBar, HeadingSwitch, ShellAppBar } from '@/screens/shell';
import { makeStyles, useTheme } from '@/theme';
import { Enter, FactLine, Panels, Screen, Text } from '@/ui';

import { ExamSection } from './study/exam-section';
import { GradeList } from './study/grade-list';
import { ScoreScaleGrid } from './study/score-scale-grid';
import { TaskScoringList } from './study/task-scoring-list';
import { useLastExam } from './study/use-last-exam';

export type StudentInfoScreenProps = {
  /** The exam a link asks for: `?exam=oge` (`examParam`). Without it — the one that was looked at last. */
  exam?: 'oge';
};

/**
 * `student.info` — «ЕГЭ · ОГЭ» (docs/spec/02-student-study.md S5, 98 O5): the points per task and the raw → scaled table for
 * the EGE (profile maths), the points per task and the grade ranges for the OGE — figures under a title each. Fully static:
 * the tables and texts are bundled, nothing is requested. The page title switches the exams; ОГЭ is in the
 * address, so «back» never walks between the two, and the last choice is kept on the device (`useLastExam`).
 *
 * A tablet has it in the dock («инфа»); a phone opens it from the profile, so its "back" leads there — with the overview under
 * the profile, not this very page: «‹ Назад» of the profile came back here, and there was no way out of the two. The back
 * button of Android does the same.
 *
 * The pass threshold is the framed chip of the scale; what the frame means stands over the table always, in one short line after
 * «Профильный уровень» — under it, it was past the edge of a phone, and it is what they come for. With the hints on it is the site's
 * fuller sentence, which is part of that chip's accessible name. The header has no line under its titles: empty on «ОГЭ», it raised them
 * over the round buttons. In English that line says what the exam is, on both pages.
 */
export function StudentInfoScreen({ exam: asked }: StudentInfoScreenProps) {
  const styles = useStyles();
  const theme = useTheme();
  const { dict, m } = useI18n();
  const t = dict.student.examInfo;
  const info = dict.student.info;
  const threshold = EGE_PROFILE_SCALE.find((row) => row.primary === EGE_PROFILE_MIN_PRIMARY);
  const thresholdLine = threshold ? format(t.threshold, { primary: threshold.primary, secondary: threshold.secondary }) : null;
  const hints = useHintsEnabled();
  const last = useLastExam();
  const exam = asked ?? last.exam;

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
      onSelect={(key) => {
        const next = parseExamKind(key);
        last.remember(next);
        if (next === 'oge') navigation.replace({ screen: 'student.info', exam: 'oge' });
        else if (asked) navigation.replace({ screen: 'student.info' });
      }}
      testID="exam-switch"
    />
  );
  const copy = m.student.info;

  return (
    <Screen
      testID="student-info-screen"
      scroll={!theme.tablet}
      maxWidth={theme.tablet ? 'full' : undefined}
      header={
        theme.tablet ? (
          <ShellAppBar titleNode={titles} />
        ) : (
          <DetailAppBar titleNode={titles} backTitle={m.shell.tabs.profile} onBack={backToProfile} />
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
              {threshold ? (
                <FactLine
                  facts={[copy.level, hints ? thresholdLine : format(copy.threshold, { primary: threshold.primary, secondary: threshold.secondary })]}
                  testID="exam-scale-threshold"
                />
              ) : null}
              <ScoreScaleGrid rows={EGE_PROFILE_SCALE} highlightPrimary={EGE_PROFILE_MIN_PRIMARY} highlightLabel={thresholdLine ?? undefined} />
            </ExamSection>
          </Panels>
        ) : (
          <Panels testID="exam-panel-oge">
            <ExamSection title={t.tasksTitle} testID="exam-section-tasks">
              <TaskScoringList items={getOgeTasks(t)} />
            </ExamSection>
            <ExamSection title={t.gradesTitle} testID="exam-section-grades">
              {info.ogeMeta ? (
                <Text variant="small" color="textMuted" testID="exam-about">
                  {keepEnd(info.ogeMeta)}
                </Text>
              ) : null}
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
}));

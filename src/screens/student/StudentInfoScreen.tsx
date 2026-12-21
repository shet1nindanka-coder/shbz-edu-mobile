import { useState } from 'react';

import { EGE_PROFILE_MIN_PRIMARY, EGE_PROFILE_SCALE, getEgeProfileTasks, getOgeGrades, getOgeTasks } from '@/domain/exam-scores';
import { format, useI18n } from '@/i18n';
import { useAppNavigation } from '@/navigation';
import { Hint } from '@/providers';
import { DetailAppBar, ShellAppBar } from '@/screens/shell';
import { makeStyles, useTheme } from '@/theme';
import { Enter, Panels, Screen, Segmented, Text } from '@/ui';

import { ExamSection } from './study/exam-section';
import { GradeList } from './study/grade-list';
import { ScoreScaleGrid } from './study/score-scale-grid';
import { TaskScoringList } from './study/task-scoring-list';

type ExamKind = 'ege' | 'oge';

/**
 * `student.info` — «Баллы» (docs/spec/02-student-study.md S5): the points per task and the raw → scaled
 * table for the EGE (profile maths), the points per task and the grade ranges for the OGE — figures under
 * a two-word title each, the site's sentences left to screen readers. Fully static: the tables and texts
 * are bundled, nothing is requested. The chosen exam is not remembered.
 *
 * A tablet has it in the dock («инфа»); a phone opens it from the profile, so its "back" leads there.
 *
 * The pass threshold is the framed chip of the scale; the sentence that says so is the scale's Hint and part
 * of that chip's accessible name. The site's page note on the two exams (`info.examsExplained`, empty in
 * Russian) is said with the exam switch (93-sync-student §2.11).
 */
export function StudentInfoScreen() {
  const styles = useStyles();
  const theme = useTheme();
  const { dict, m } = useI18n();
  const t = dict.student.examInfo;
  const [exam, setExam] = useState<ExamKind>('ege');
  const threshold = EGE_PROFILE_SCALE.find((row) => row.primary === EGE_PROFILE_MIN_PRIMARY);
  const thresholdLine = threshold ? format(t.threshold, { primary: threshold.primary, secondary: threshold.secondary }) : null;
  const explained = dict.student.info.examsExplained.trim();

  const navigation = useAppNavigation();
  const exams = (
    <Segmented
      options={[
        { value: 'ege', label: t.ege },
        { value: 'oge', label: t.oge },
      ]}
      value={exam}
      onChange={setExam}
      accessibilityLabel={explained ? `${t.tablistAria}. ${explained}` : t.tablistAria}
      role="tab"
      fill={!theme.tablet}
      testID="exam-segments"
    />
  );

  return (
    <Screen
      testID="student-info-screen"
      scroll={!theme.tablet}
      maxWidth={theme.tablet ? 'full' : undefined}
      header={
        theme.tablet ? (
          <ShellAppBar title={m.shell.tabs.info} aside={exams} />
        ) : (
          <DetailAppBar title={m.shell.tabs.info} backTitle={m.shell.tabs.profile} onBack={navigation.openSettings} aside={exams} />
        )
      }
    >
      {/* The key replays the panel's entrance when the exam changes. */}
      <Enter key={exam} duration={180} style={theme.tablet ? styles.fill : undefined}>
        {exam === 'ege' ? (
          <Panels testID="exam-panel-ege">
            <ExamSection title={m.student.info.tasksTitle} testID="exam-section-tasks">
              <TaskScoringList items={getEgeProfileTasks(t)} />
            </ExamSection>
            <ExamSection title={t.scaleTitle} testID="exam-section-scale">
              <ScoreScaleGrid rows={EGE_PROFILE_SCALE} highlightPrimary={EGE_PROFILE_MIN_PRIMARY} highlightLabel={thresholdLine ?? undefined} />
              {thresholdLine ? (
                <Hint>
                  <Text variant="hint" color="textMuted" style={styles.hint} testID="exam-scale-threshold">
                    {thresholdLine}
                  </Text>
                </Hint>
              ) : null}
            </ExamSection>
          </Panels>
        ) : (
          <Panels testID="exam-panel-oge">
            <ExamSection title={m.student.info.tasksTitle} testID="exam-section-tasks">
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

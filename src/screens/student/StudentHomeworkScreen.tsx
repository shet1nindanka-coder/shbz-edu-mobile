import { useRef } from 'react';
import { useWindowDimensions, type ScrollViewInstance } from 'react-native';

import { titleLines } from '@/domain/keep-together';
import type { ScreenParams } from '@/navigation';
import { DetailAppBar, useBackTitle } from '@/screens/shell';
import { useTheme } from '@/theme';
import { Screen, Text, useTextScale } from '@/ui';

import { StudentHomeworksScreen } from './StudentHomeworksScreen';
import { HomeworkDetail } from './work/homework-detail';

/** Route params of `student.homework` (docs/spec/00-unified-contract.md §3; `ScreenParams` in src/navigation/routes.ts). */
export type StudentHomeworkScreenProps = ScreenParams['student.homework'];

/**
 * `student.homework` — one homework: a pushed screen of the «дз» section on a phone. On a tablet a link — a deadline of the
 * calendar, the bell — shows what the section itself does: the list with this homework picked in it, not a narrow page.
 */
export function StudentHomeworkScreen(props: StudentHomeworkScreenProps) {
  const theme = useTheme();
  return theme.tablet ? <StudentHomeworksScreen homework={props} /> : <HomeworkPage {...props} />;
}

function HomeworkPage({ assignmentId, checked, number }: StudentHomeworkScreenProps) {
  // Asked by the page, not by its body: the body comes after the data, and by then something may lie over the page.
  const backTitle = useBackTitle();
  const scrollRef = useRef<ScrollViewInstance>(null);
  const theme = useTheme();
  const { scale } = useTextScale();
  // Beside the two round buttons, the PDF of the tasks and the theory.
  const titleRoom = useWindowDimensions().width - 2 * theme.space.gutter - 2 * theme.sizes.minTouch - theme.space.sm - theme.space.md;
  return (
    <HomeworkDetail
      assignmentId={assignmentId}
      checked={checked}
      initialNumber={number}
      scrollRef={scrollRef}
    >
      {({ title, subtitle, longTitle, action, body, footer, refreshing, refresh }) => (
        <Screen
          testID="student-homework-screen"
          header={
            <DetailAppBar
              title={title}
              // «ДЗ 3 · Квадратные функции, Производная и исследование функций», «ДЗ 1 · Логарифмические уравнения»: a step
              // smaller (24 · 20 of the scale) and whole. The header's own three lines cut the second topic, and took the room of
              // the statement on a small phone.
              titleNode={
                longTitle ? (
                  <Text variant="pageTitleRow" accessibilityRole="header" accessibilityLabel={title}>
                    {titleLines(title, titleRoom, theme.typography.pageTitleRow.fontSize * scale)}
                  </Text>
                ) : undefined
              }
              subtitle={subtitle}
              backTitle={backTitle}
              right={action}
            />
          }
          footer={footer ?? undefined}
          scrollRef={scrollRef}
          refreshing={refreshing}
          onRefresh={refresh}
        >
          {body}
        </Screen>
      )}
    </HomeworkDetail>
  );
}

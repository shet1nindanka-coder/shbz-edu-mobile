import { useRef } from 'react';
import type { ScrollViewInstance } from 'react-native';

import { useI18n } from '@/i18n';
import type { ScreenParams } from '@/navigation';
import { DetailAppBar } from '@/screens/shell';
import { useTheme } from '@/theme';
import { Screen, Text } from '@/ui';

import { HomeworkDetail } from './work/homework-detail';

/** Route params of `student.homework` (docs/spec/00-unified-contract.md §3; `ScreenParams` in src/navigation/routes.ts). */
export type StudentHomeworkScreenProps = ScreenParams['student.homework'];

/**
 * `student.homework` — one homework as a pushed screen of the «дз» section (a phone; a tablet shows the
 * same `HomeworkDetail` in the right panel of the list, and this screen when it is opened by a link).
 */
export function StudentHomeworkScreen({ assignmentId }: StudentHomeworkScreenProps) {
  const { m } = useI18n();
  const theme = useTheme();
  const scrollRef = useRef<ScrollViewInstance>(null);
  return (
    <HomeworkDetail assignmentId={assignmentId} onScrollToTop={() => scrollRef.current?.scrollTo({ y: 0, animated: true })}>
      {({ title, subtitle, longTitle, action, body, refreshing, refresh }) => (
        <Screen
          testID="student-homework-screen"
          header={
            <DetailAppBar
              title={title}
              // «ДЗ 3 · Квадратные функции, Производная и исследование функций»: a step smaller (24 · 20 of the scale) and
              // whole. The header's own three lines cut the second topic.
              titleNode={
                longTitle ? (
                  <Text variant={theme.tablet ? 'loginTitle' : 'pageTitleRow'} color="textStrong" accessibilityRole="header">
                    {title}
                  </Text>
                ) : undefined
              }
              subtitle={subtitle}
              backTitle={m.shell.tabs.homeworks}
              right={action}
            />
          }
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

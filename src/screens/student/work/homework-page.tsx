import type { RefObject } from 'react';
import { useWindowDimensions, type ScrollViewInstance } from 'react-native';

import { titleLines } from '@/domain/keep-together';
import { DetailAppBar } from '@/screens/shell';
import { useTheme } from '@/theme';
import { Screen, Text, useTextScale } from '@/ui';

import { useHomeworkParts, type HomeworkPartsStore } from './homework-parts';

export type HomeworkPageProps = {
  assignmentId: string;
  parts: HomeworkPartsStore;
  /** Where «back» leads: «‹ Домашние задания», «‹ Обзор». */
  backTitle: string;
  /** Default: the way he came. */
  onBack?: () => void;
  scrollRef: RefObject<ScrollViewInstance | null>;
};

/** One homework as a page of its own: on a phone, and in a window of a tablet as narrow as one. */
export function HomeworkPage({ assignmentId, parts: store, backTitle, onBack, scrollRef }: HomeworkPageProps) {
  const theme = useTheme();
  const { scale } = useTextScale();
  // Beside the two round buttons, the PDF of the tasks and the theory.
  const titleRoom = useWindowDimensions().width - 2 * theme.space.gutter - 2 * theme.sizes.minTouch - theme.space.sm - theme.space.md;
  const parts = useHomeworkParts(store, assignmentId);
  if (!parts) return null;
  const { title, subtitle, longTitle, action, body, footer, refreshing, refresh } = parts;
  return (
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
          onBack={onBack}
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
  );
}

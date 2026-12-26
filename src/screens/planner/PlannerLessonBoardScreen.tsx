import { useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';

import { errorText } from '@/api';
import { LoadFailure, isWaitingForNetwork } from '@/components/load-failure';
import { useI18n } from '@/i18n';
import type { ScreenParams } from '@/navigation';
import { DetailAppBar, NotFoundScreen, useBackTitle } from '@/screens/shell';
import { useNowTick } from '@/services/clock';
import { LoadingState, Screen } from '@/ui';

import { LessonBoardView } from './lessons/lesson-board-view';
import { useLessonBoard } from './lessons/use-lesson-board';
import { useLessonWhen } from './lessons/use-lesson-when';
import { knownLesson } from './shared/known-lesson';

/** Route params of `planner.lessonBoard` (docs/spec/00-unified-contract.md §3; `ScreenParams` in src/navigation/routes.ts). */
export type PlannerLessonBoardScreenProps = ScreenParams['planner.lessonBoard'];

/**
 * `planner.lessonBoard` (docs/spec/05-teacher-lessons-plans.md §1.3, §1.4; 95-sync-lessons §2.3, §2.4): the lesson as its
 * leader runs it. This file reads the board and shows its first load, its failure and «not found»; the page itself is
 * `LessonBoardView`. While it is read the header has the name and the time of the lesson already, from whatever has told the app of it: it
 * said «Занятия», as the link over it, and a teacher could not tell whether his lesson had been made at all.
 *
 * `studentId` — the overview asks for the work of this student: his numbers open over the board; `homeworkNumberId` — on this one of them.
 */
export function PlannerLessonBoardScreen({ lessonId, studentId, homeworkNumberId }: PlannerLessonBoardScreenProps) {
  const { dict, m } = useI18n();
  const backTitle = useBackTitle();
  const queryClient = useQueryClient();
  const known = useMemo(() => knownLesson(queryClient, lessonId), [queryClient, lessonId]);
  const whenOf = useLessonWhen(useNowTick(60_000));
  const controller = useLessonBoard(lessonId);
  const { data: lesson, board } = controller;

  // `404 lessonNotFound`: deleted, or it belongs to another teacher — with the server's own words.
  if (controller.notFound) return <NotFoundScreen description={errorText(board.error, dict.shells.notFoundDescription)} />;

  if (!lesson) {
    return (
      <Screen
        testID="planner-lesson-board-screen"
        header={<DetailAppBar title={known?.name ?? m.planner.lessonBoard.loadingTitle} subtitle={(known && whenOf(known)) ?? undefined} backTitle={backTitle} />}
        // As wide as the loaded board: its header must not move when the lesson arrives.
        maxWidth="full"
      >
        {board.isError || isWaitingForNetwork(board) ? (
          <LoadFailure query={board} testID="lesson-board-error" />
        ) : (
          <LoadingState variant="list" count={5} accessibilityLabel={m.common.a11y.loading} testID="lesson-board-loading" />
        )}
      </Screen>
    );
  }

  return <LessonBoardView lesson={lesson} controller={controller} backTitle={backTitle} openStudentId={studentId} openNumberId={homeworkNumberId} />;
}

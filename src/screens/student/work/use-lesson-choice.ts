import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';

import { qk } from '@/api';
import type { ActiveLessonDto, ScheduleLessonDto } from '@/api/types';
import { useAppNavigation } from '@/navigation';
import { useChosenLesson } from '@/services/live-lesson';
import { refreshQueries } from '@/services/query';

import { asksWhichLesson, isKeptChoice, keepsOpenPage, linkedLesson, openOwnLessons, tabTurnsAt, type OpenLesson } from './lesson-choice';

/** For so long after a press on a row another one does nothing: the lesson he has left stands as a row under the finger that has pressed the new one. */
const SETTLE_MS = 800;

const NO_LESSONS: readonly ScheduleLessonDto[] = [];

export type LessonChoiceInput = {
  /** The lesson the last answer has, while it is open; it is the server's pick, or the one he has chosen. */
  current: ActiveLessonDto | null;
  /** When the server gave it, epoch ms; 0 — it has not answered. */
  readAt: number;
  /** His whole schedule; undefined — not read. */
  lessons: readonly ScheduleLessonDto[] | undefined;
  /** It is on its way, and nothing has failed yet. */
  scheduleReading: boolean;
  /** The server's now, in steps. */
  nowMs: number;
  /** The tab is in front and the app is open. */
  live: boolean;
  /** `?lesson=` of the address. */
  link: string | undefined;
};

export type LessonChoiceState = {
  /**
   * `reading` — which lesson it will be is on its way: the loading state, and nobody is marked present at the former one; `question` — «Какое занятие
   * открыть?»; `page` — the lesson of the answer, or the page that waits for one.
   */
  shows: 'reading' | 'question' | 'page';
  /** His lessons that are open now: the rows of the question; over a lesson — all but that one. */
  rows: OpenLesson[];
  /** He presses one of them. */
  open: (lessonId: string) => void;
  /** The one he has pressed could not be opened. */
  failed: boolean;
  closeFailure: () => void;
  /** When another lesson takes the tab by the schedule; null — none does, or he has chosen this one. */
  turnsAt: string | null;
};

/**
 * Which of his lessons the tab «Занятие» shows when several are open (102 · 4.14); the rules are in `lesson-choice.ts`, the choice itself lies in
 * `@/services/live-lesson`. The screen draws what `shows` says and must not draw the lesson of the answer otherwise: its page marks him present.
 *
 * Before the schedule has come nobody knows whether there is a second lesson: a lesson he has not entered waits for the first answer of it, one request
 * beside its own. A failed one is not waited for: the server's pick opens, as it always did.
 */
export function useLessonChoice({ current, readAt, lessons, scheduleReading, nowMs, live, link }: LessonChoiceInput): LessonChoiceState {
  const navigation = useAppNavigation();
  const queryClient = useQueryClient();
  const { chosen, switchingTo, failed, choose, closeFailure } = useChosenLesson();
  const known = lessons ?? NO_LESSONS;
  // The clock of the page goes in steps of some seconds: a lesson that has just opened for the server was still ahead for it, and with it the other one.
  const now = Math.max(nowMs, readAt);
  const open = openOwnLessons(known, now);
  const isChosen = open.some(({ lesson }) => lesson.id === chosen);
  // The lesson whose page has stood in front of him, or that he has pressed: it is never turned into the question.
  const [standing, setStanding] = useState<string | null>(null);

  const linked = linkedLesson(known, link, now, scheduleReading);
  const isReading =
    switchingTo !== null ||
    (linked !== 'ignore' && current?.lessonId !== link) ||
    (current !== null && lessons === undefined && scheduleReading && current.joinedAt === null && chosen === null && standing !== current.lessonId);
  // A link is an answer before it is written down as one: for a frame the question stood there.
  const meant = linked === 'open' ? (link ?? null) : chosen;
  const shows = isReading ? 'reading' : current !== null && asksWhichLesson(open, { active: current, chosen: meant, standing }) ? 'question' : 'page';
  const page = shows === 'page' ? current : null;
  if (live && page !== null && standing !== page.lessonId) setStanding(page.lessonId);

  const pressedAt = useRef(0);
  const go = async (lessonId: string) => {
    setStanding(lessonId);
    if ((await choose(lessonId, { keep: isKeptChoice(open, lessonId, now) })) !== 'closed') return;
    // Its row goes with the schedule that has learnt of it.
    void refreshQueries(queryClient, { queryKey: qk('studentStudy', 'getSchedule'), exact: true });
  };
  const goRef = useRef(go);
  useEffect(() => {
    goRef.current = go;
  });

  const held = live && page !== null && !isChosen && keepsOpenPage(open, page.lessonId) ? page.lessonId : null;
  useEffect(() => {
    if (held !== null) void choose(held);
  }, [choose, held]);

  // The link is followed once; then it leaves the address, so the same one can be pressed again.
  const followed = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (link === undefined) followed.current = undefined;
    if (link === undefined || !live || linked === 'wait') return;
    if (linked === 'open' && followed.current !== link) void goRef.current(link);
    followed.current = link;
    // A moment later: on arrival the page he has come from may still be the one the router calls the current.
    const timer = setTimeout(() => navigation.setParams({ lesson: undefined }), 0);
    return () => clearTimeout(timer);
  }, [link, linked, live, navigation]);

  // The words about a failure belong to the page they stood on.
  useEffect(() => (live ? closeFailure : undefined), [closeFailure, live]);

  const turns = current !== null && !isChosen ? tabTurnsAt(known, current.lessonId, readAt) : null;
  return {
    shows,
    rows: open.filter(({ lesson }) => lesson.id !== page?.lessonId),
    open: (lessonId) => {
      if (Date.now() - pressedAt.current < SETTLE_MS) return;
      pressedAt.current = Date.now();
      void go(lessonId);
    },
    failed,
    closeFailure,
    turnsAt: turns === null ? null : new Date(turns).toISOString(),
  };
}

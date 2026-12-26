// What has come of a solution handed in from the whiteboard, said on the whiteboard [MOBILE]: he frames it, goes on writing, and hears
// «№ 010213: Принято» where he is — before, the answer waited on «Занятие», and nobody on the board asked for it (Артём). The remark of
// the check stays there; of a hand-in made elsewhere nothing is said here.
import { useQuery } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';

import { qk, useApi } from '@/api';
import type { LessonItemDto, LessonSubmissionDto } from '@/api/types';
import { checkErrorText } from '@/domain/solution-check-error-text';
import { format, useI18n } from '@/i18n';
import { useScreenLive } from '@/navigation';

import { isCheckRunning, lessonFailure, lessonOutcome } from '../student/work/logic';
import { useLessonChecks } from '../student/work/use-lesson-checks';
import { useLessonOutcomeTexts } from '../student/work/use-lesson-outcome-texts';
import { outcomesToTell } from './board-hand-in';

/** The submissions handed in from here whose check is still on, by the item. */
type Waiting = ReadonlyMap<string, string>;

const NONE: Waiting = new Map();

/** Returns what to call with a submission the server has just taken from the board. */
export function useBoardOutcomes({ lessonId, onToast }: { lessonId: string; onToast: (text: string) => void }): (submission: LessonSubmissionDto) => void {
  const api = useApi();
  const live = useScreenLive();
  const { dict, m } = useI18n();
  const texts = useLessonOutcomeTexts();
  const [waiting, setWaiting] = useState<Waiting>(NONE);
  // The lesson as the tab under the board keeps it: `useLessonChecks` folds its answers into the same entry.
  const { data } = useQuery({ queryKey: qk('studentWork', 'getLiveLesson'), queryFn: ({ signal }) => api.studentWork.getLiveLesson({ signal }), enabled: false });
  const active = data?.active?.lessonId === lessonId ? data.active : null;
  const items = active?.items.filter((item) => item.submission !== null && waiting.get(item.id) === item.submission.id) ?? [];
  useLessonChecks(active && items.length > 0 ? { lessonId, items } : null, live);

  const wordOf = (item: LessonItemDto): string | null => {
    const failure = lessonFailure(item);
    const outcome = failure ? checkErrorText(failure.errorCode, dict.student.checkErrors) : (lessonOutcome(item, texts)?.text ?? null);
    return outcome && format(m.studentWork.lesson.outcomeA11y, { number: item.number, outcome });
  };
  // By the submission: a check ends once, and its word is said once.
  const told = useRef(new Set<string>());
  const ended = items.flatMap((item) => {
    const word = isCheckRunning(item.submission?.status) ? null : wordOf(item);
    return item.submission && word ? [{ id: item.submission.id, word }] : [];
  });
  useEffect(() => {
    const news = outcomesToTell(ended, told.current);
    if (!news) return;
    for (const id of news.ids) told.current.add(id);
    onToast(news.text);
  });

  return useCallback((submission) => {
    if (isCheckRunning(submission.status)) setWaiting((known) => new Map(known).set(submission.itemId, submission.id));
  }, []);
}

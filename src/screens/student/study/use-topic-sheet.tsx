import { useQuery } from '@tanstack/react-query';
import { useState, type ReactElement } from 'react';

import { qk, useApi } from '@/api';
import type { GetHomeworksResponse, StudentProgressTopicDto } from '@/api/types';
import { AllNumbersSheet } from '@/components/numbers';
import { keepTogether } from '@/domain/keep-together';
import { format, useI18n } from '@/i18n';
import { useCurrentTab, useSectionOpened } from '@/navigation';

import { progressReturn, unsetNumberIds, type ProgressReturn } from './home-model';

/**
 * The numbers of a topic of «Мой прогресс», over the overview. The page draws `sheet` beside itself and calls `open(topicId)`: in the card
 * it was mounted anew, and gone, when a tablet was split. A number opens over the overview; «Назад» finds the sheet of its topic again, or
 * a student who looks through a topic would start from the overview every time. «обзор» in the dock is not «Назад»: the bare overview comes.
 *
 * Under the title stands what the fraction of its row means, «Засчитано 5 из 8»: «5/8» was read as «решено 5», and the group here said
 * «Решено · 1». The unmarked numbers nobody has given come last, apart from those that wait (`unsetNumberIds`).
 */
export function useTopicSheet({
  topics,
  homeworks,
  now,
  onOpenNumber,
  testID,
}: {
  topics: readonly StudentProgressTopicDto[];
  /** As the page has them; undefined — not read. */
  homeworks: GetHomeworksResponse | undefined;
  /** Server-corrected now. */
  now: number;
  /** A number of the topic was pressed. */
  onOpenNumber: (number: string) => void;
  testID?: string;
}): { open: (topicId: string) => void; sheet: ReactElement } {
  const [openId, setOpenId] = useState<string | null>(null);
  const [visible, setVisible] = useState(false);
  // The number opened from the sheet, until the student is back (`progressReturn`).
  const [away, setAway] = useState<ProgressReturn | null>(null);
  const next = progressReturn(away, useCurrentTab());
  if (next !== away) {
    setAway(next === 'back' ? null : next);
    if (next === 'back') setVisible(true);
  }
  useSectionOpened('student.home', () => {
    setAway(null);
    setVisible(false);
  });
  const api = useApi();
  const { m } = useI18n();
  const copy = m.student.home;
  // Which of the numbers wait on the lesson that is on: nobody needs it before a topic is open.
  const lesson = useQuery({
    queryKey: qk('studentWork', 'getLiveLesson'),
    queryFn: ({ signal }) => api.studentWork.getLiveLesson({ signal }),
    enabled: openId !== null,
  });
  // The sheet keeps its topic while it slides away.
  const topic = openId ? (topics.find((entry) => entry.id === openId) ?? null) : null;
  const unset = topic && unsetNumberIds(topic, homeworks, lesson.data?.active, now);
  return {
    open: (topicId) => {
      setAway(null);
      setOpenId(topicId);
      setVisible(true);
    },
    sheet: (
      <AllNumbersSheet
        visible={visible}
        onClose={() => setVisible(false)}
        title={topic?.title}
        numbers={topic?.numbers ?? []}
        note={topic ? keepTogether(format(copy.progressDone, { done: topic.counts.green + topic.counts.yellow, total: topic.counts.total })) : undefined}
        apart={unset ? { title: copy.progressUnset, ids: unset } : undefined}
        onSelect={(id) => {
          const number = topic?.numbers.find((entry) => entry.id === id)?.number;
          setVisible(false);
          if (!number) return;
          setAway('leaving');
          onOpenNumber(number);
        }}
        testID={testID}
      />
    ),
  };
}

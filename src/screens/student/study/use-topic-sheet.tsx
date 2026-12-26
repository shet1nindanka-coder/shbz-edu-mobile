import { useState, type ReactElement } from 'react';

import type { StudentProgressTopicDto } from '@/api/types';
import { AllNumbersSheet } from '@/components/numbers';
import { useCurrentTab } from '@/navigation';

import { progressReturn, type ProgressReturn } from './home-model';

/**
 * The numbers of a topic of «Мой прогресс», over the overview. The page draws `sheet` beside itself and calls `open(topicId)`: in the card
 * it was mounted anew, and gone, when a tablet was split. A number opens over the overview; «Назад» finds the sheet of its topic again, or
 * a student who looks through a topic would start from the overview every time.
 */
export function useTopicSheet({
  topics,
  onOpenNumber,
  testID,
}: {
  topics: readonly StudentProgressTopicDto[];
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
  // The sheet keeps its topic while it slides away.
  const topic = openId ? (topics.find((entry) => entry.id === openId) ?? null) : null;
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

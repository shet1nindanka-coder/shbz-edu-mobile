import { useSyncExternalStore } from 'react';

import type { NumberDrafts } from '@/domain/topic-number-drafts';

import { numberDraftsOf, subscribeNumberDrafts } from './number-drafts-store';

/** The typed, unsaved texts of a topic's numbers — the rows of the editor that say «не сохранено». */
export function useNumberDrafts(topicId: string): NumberDrafts {
  const snapshot = () => numberDraftsOf(topicId);
  return useSyncExternalStore(subscribeNumberDrafts, snapshot, snapshot);
}

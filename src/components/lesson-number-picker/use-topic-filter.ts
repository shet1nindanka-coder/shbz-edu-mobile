import { useState } from 'react';

import { NO_TOPIC_FILTER, filterTopicNumbers, searchedDigits, topicOfDigits, withLevel, type TopicFilter } from './topic-filter';

/**
 * The state of `TopicTools` beside the chosen topic, which is the page's own: a level, or digits that may lead to another topic — the select then shows
 * that one. A topic that is chosen by hand begins anew (`reset` in its `onChange`).
 *
 *   const filter = useTopicFilter(topics, topic, setTopicId);
 *   <TopicTools numbers={topic.numbers} {...filter.tools} testID="assign" />
 *   filter.missing ? <NumberNotFound digits={filter.missing} onReset={filter.reset} … /> : filter.shown.map(…)
 */
export function useTopicFilter<N extends { id: string; number: string }>(
  topics: readonly { id: string; numbers: readonly N[] }[],
  topic: { id: string; numbers: readonly N[] } | null,
  onTopic: (topicId: string) => void,
) {
  const [filter, setFilter] = useState<TopicFilter>(NO_TOPIC_FILTER);
  const shown = filterTopicNumbers<N>(topic?.numbers ?? [], filter);
  const digits = searchedDigits(filter);
  return {
    filter,
    /** The numbers of the topic that are left, in the order of the bank. */
    shown,
    /** The digits that no topic has: «№ 132 нет». */
    missing: digits !== null && shown.length === 0 ? digits : null,
    /** Digits are typed: what they have found is shown whatever fold it stands in. */
    searching: digits !== null,
    reset: () => setFilter(NO_TOPIC_FILTER),
    tools: {
      filter,
      onLevel: (level: number | null) => setFilter(withLevel(topic?.numbers ?? [], filter, level)),
      onDigits: (typed: string) => {
        // Who types a number looks for that number, whatever its level.
        const next: TopicFilter = { level: typed === '' ? filter.level : null, digits: typed };
        setFilter(next);
        const found = topicOfDigits<N>(topics, topic?.id ?? null, next);
        if (found !== null && found !== topic?.id) onTopic(found);
      },
    },
  };
}

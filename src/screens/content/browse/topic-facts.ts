// What a row of the topics list says (97-sync-developer §2.6, 98 §3.4): no zero is written or spoken.
// No React, no React Native: covered by tests/content-browse.test.ts.
import type { TopicListItem } from '@/api/types';
import { plural, type Dictionary, type Locale } from '@/lib/i18n';

export type TopicFacts = {
  /** «24» on the right: how many problems the topic has; undefined — none. */
  count: string | undefined;
  /** «номеров пока нет» under the title of a topic without problems; undefined — the figure says enough. */
  caption: string | undefined;
  /** «24 номера · 3 ученика решали», with «номеров пока нет» for none; nobody has solved anything — nothing about it. */
  spoken: string;
};

export function topicFacts(topic: Pick<TopicListItem, 'totalNumbers' | 'studentsWithActivity'>, dict: Dictionary, locale: Locale): TopicFacts {
  const { totalNumbers: numbers, studentsWithActivity: students } = topic;
  const t = dict.topics.list;
  const empty = numbers === 0;
  return {
    count: empty ? undefined : String(numbers),
    caption: empty ? t.noNumbers : undefined,
    spoken: [
      empty ? t.noNumbers : plural(locale, numbers, dict.topics.widgets.numberForms),
      students > 0 ? plural(locale, students, t.studentsForms) : null,
    ]
      .filter(Boolean)
      .join(' · '),
  };
}

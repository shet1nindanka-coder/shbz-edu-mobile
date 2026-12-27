import type { ConsentCounts } from '@/api/types';
import { format, useI18n } from '@/i18n';
import { useAppNavigation } from '@/navigation';
import { ListCard, ListRow } from '@/ui';

export type ConsentCounterRowProps = {
  /** `consents` of the list: the viewer's favourites and the students of his lessons of the week; null — there is nobody to count. */
  consents: ConsentCounts | null | undefined;
  /** All students of the platform: when there are more than were counted, the row says so. */
  all: number;
};

/**
 * «Родители ответили: 5 из 9» over a list of students (100 §6.3), the way to «Согласия родителей». Not drawn when everybody has answered. The page leaves
 * it out while its list is searched or filtered: it is about other people then.
 */
export function ConsentCounterRow({ consents, all }: ConsentCounterRowProps) {
  const { dict } = useI18n();
  const navigation = useAppNavigation();
  const t = dict.consent.teacher;
  if (!consents || consents.answered >= consents.total) return null;
  const { answered, total } = consents;
  return (
    <ListCard testID="consent-counter">
      <ListRow
        title={format(t.counter, { n: answered, total })}
        titleLines={2}
        // «5 из 7» read as «всех» without it (the site's testers, 26.12.2026).
        subtitle={all > total ? format(t.counterScope, { all }) : undefined}
        subtitleLines={2}
        chevron
        divider={false}
        onPress={() => navigation.open({ screen: 'teacher.consents' })}
        accessibilityHint={t.title}
        testID="consent-counter-row"
      />
    </ListCard>
  );
}

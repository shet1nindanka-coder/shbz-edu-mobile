import type { ConsentCounts } from '@/api/types';
import { keepTogether } from '@/domain/keep-together';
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
 * «Согласия родителей / Ответили 12 из 16, всего учеников 45» over a list of students (100 §6.3), the way to that page. Called what it opens: «Родители
 * ответили: 27 из 45» did not say to what (two teachers, round 9). How many have answered stands under it in words: a bare «12/16» at the edge was of
 * nobody knew what, and the line before it said whom it is about first (round 10). That sentence of the site is spoken. Not drawn when everybody
 * has answered. The page leaves it out while its list is searched or filtered: it is about other people then.
 */
export function ConsentCounterRow({ consents, all }: ConsentCounterRowProps) {
  const { dict, m } = useI18n();
  const navigation = useAppNavigation();
  const t = dict.consent.teacher;
  if (!consents || consents.answered >= consents.total) return null;
  const { answered, total } = consents;
  const words = m.common.consents;
  // «… из 16» and «45» stay with their words.
  const caption = format(all > total ? words.answeredOfAll : words.answered, { n: answered, total, all }).split(', ').map(keepTogether).join(', ');
  // «5 из 7» read as «всех» without it (the site's testers, 26.12.2026; 100 O10).
  const scope = all > total ? format(t.counterScope, { all }) : undefined;
  return (
    <ListCard testID="consent-counter">
      <ListRow
        title={t.title}
        subtitle={caption}
        subtitleLines={2}
        chevron
        divider={false}
        onPress={() => navigation.open({ screen: 'teacher.consents' })}
        accessibilityLabel={[t.title, format(t.counter, { n: answered, total }), scope].filter(Boolean).join('. ')}
        testID="consent-counter-row"
      />
    </ListCard>
  );
}

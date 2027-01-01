import { View } from 'react-native';

import type { HomeworkPlanListItem } from '@/api/types';
import { format, plural, useI18n } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';
import { Chip, ListRow, Spinner, accessibilityLabelOf } from '@/ui';

import { draftRowMark } from './drafts-logic';
import { DraftCaption, useDraftFacts } from './draft-facts';

export type DraftRowProps = {
  plan: HomeworkPlanListItem;
  /** The list's clock: «до пятницы» / «просрочено 2 дня» are counted from it. */
  now: number;
  /** The draft the panel next to the list shows (tablet). */
  selected?: boolean;
  divider?: boolean;
  onPress: (plan: HomeworkPlanListItem) => void;
};

/**
 * One homework draft of the list (98 §3.5, R18). The draft of one student is his name, with the topic and the deadline under
 * it; of several — its title, «3 ученика» and the deadline. Only the deadline turns red, when it has passed with sets still
 * to issue. One that has waited for two weeks says under them when it was made. Failed picks are a red chip with a word under the caption, as in the row of a lesson. On the right one element: a
 * spinner while the AI selects, «1/3» of a partly issued one, else the number of problems of the only student. What the eye
 * does not get is the row's spoken name.
 */
export function DraftRow({ plan, now, selected = false, divider, onPress }: DraftRowProps) {
  const theme = useTheme();
  const styles = useStyles();
  const { dict, m, locale } = useI18n();
  const t = dict.planner.homeworkPlans.list;
  const facts = useDraftFacts(plan, now);
  const mark = draftRowMark(plan);

  const spokenMark =
    mark === null
      ? null
      : mark.kind === 'errors'
        ? // The site's tooltip of the errors chip: where to see and retry them.
          accessibilityLabelOf([format(dict.planner.common.errorsCount, { n: mark.count }), dict.planner.common.errorsCountDraftHint])
        : mark.kind === 'selecting'
          ? t.selecting
          : mark.kind === 'partly'
            ? format(t.issuedOf, { issued: mark.issued, total: mark.total })
            : plural(locale, mark.count, t.numberForms);

  return (
    <ListRow
      title={facts.title}
      // An auto title («ДЗ · Производная и исследование функций») is long, and its end tells two drafts apart.
      titleLines={2}
      subtitleNode={
        mark?.kind === 'errors' ? (
          <View style={styles.caption}>
            <DraftCaption facts={facts} />
            <Chip tone="red" label={format(dict.planner.common.errorsCount, { n: mark.count })} />
          </View>
        ) : (
          <DraftCaption facts={facts} />
        )
      }
      meta={
        mark?.kind === 'partly'
          ? format(m.common.numbers.doneOf, { done: mark.issued, total: mark.total })
          : mark?.kind === 'numbers'
            ? String(mark.count)
            : undefined
      }
      right={mark?.kind === 'selecting' ? <Spinner size={theme.sizes.icon.sm} color="accentSolid" /> : undefined}
      selected={selected}
      divider={divider}
      onPress={() => onPress(plan)}
      accessibilityLabel={accessibilityLabelOf([
        format(m.planner.drafts.openDraft, { title: plan.title }),
        plan.soloStudentName,
        // An auto title already names the topic.
        facts.fact !== null && !plan.title.includes(facts.fact) ? facts.fact : null,
        facts.deadline.text,
        facts.made?.text ?? null,
        spokenMark,
      ])}
      testID={`draft-card-${plan.id}`}
    />
  );
}

const useStyles = makeStyles((t) => ({
  caption: { gap: t.space.xxs, alignItems: 'flex-start' },
}));

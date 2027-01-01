import { View } from 'react-native';

import type { HomeworkPlanListItem } from '@/api/types';
import { keepCount, pickFailedText } from '@/components/lesson-row';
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
 * to issue. One that has waited for two weeks says under them when it was made. Failed picks are a red chip under the caption, in the words of
 * the lesson rows. On the right one element: a spinner while the AI selects, «1/3» of a partly issued one, else «4 номера» of the only
 * student — bare, «34», «40» and «1/2» meant different things in one column. What the eye does not get is the row's spoken name.
 */
export function DraftRow({ plan, now, selected = false, divider, onPress }: DraftRowProps) {
  const theme = useTheme();
  const styles = useStyles();
  const { dict, m, locale } = useI18n();
  const t = dict.planner.homeworkPlans.list;
  const facts = useDraftFacts(plan, now);
  const mark = draftRowMark(plan);
  const failed = mark?.kind === 'errors' ? pickFailedText(plan, mark.count, locale, m.common.lesson) : null;
  const size = mark?.kind === 'numbers' ? plural(locale, mark.count, t.numberForms) : null;

  const spokenMark =
    failed !== null
      ? // The site's tooltip of the errors chip: where to see and retry them.
        accessibilityLabelOf([failed, dict.planner.common.errorsCountDraftHint])
      : mark?.kind === 'selecting'
        ? t.selecting
        : mark?.kind === 'partly'
          ? format(t.issuedOf, { issued: mark.issued, total: mark.total })
          : size;

  return (
    <ListRow
      title={facts.title}
      // An auto title («ДЗ · Производная и исследование функций») is long, and its end tells two drafts apart.
      titleLines={2}
      subtitleNode={
        failed !== null ? (
          <View style={styles.caption}>
            <DraftCaption facts={facts} />
            <Chip tone="red" label={keepCount(failed)} lines={2} />
          </View>
        ) : (
          <DraftCaption facts={facts} />
        )
      }
      meta={mark?.kind === 'partly' ? format(m.common.numbers.doneOf, { done: mark.issued, total: mark.total }) : (size ?? undefined)}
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

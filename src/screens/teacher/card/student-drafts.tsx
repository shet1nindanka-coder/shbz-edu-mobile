import { View } from 'react-native';

import { errorText } from '@/api';
import { DisclosureRow } from '@/components/disclosure-row';
import { loadFailureOf } from '@/components/load-failure';
import { formatDayMonthTime } from '@/domain/dates';
import { deadlineCaption } from '@/domain/deadline-caption';
import { keepTogether } from '@/domain/keep-together';
import { format, plural, useI18n } from '@/i18n';
import { useAppNavigation } from '@/navigation';
import { useNowTick } from '@/services/clock';
import { makeStyles, useTheme } from '@/theme';
import { FactLine, ListCard, ListRow, Notice, Spinner, Text, TextButton } from '@/ui';

import { usePanelRow } from '../students/use-panel-row';
import type { StudentDraftsQuery } from './use-student-drafts';

export type StudentDraftsProps = {
  drafts: StudentDraftsQuery;
  /** The fold «Черновики ДЗ (3)». The page keeps it: a turned tablet lays its list out anew. */
  open: boolean;
  onToggle: () => void;
  /** The first rows of a tablet's list panel, no card of their own over it: they stand as those of the panel (`usePanelRow`). */
  panel?: boolean;
};

/**
 * The student's homework drafts over «Выдать» and «Проверка» (the site's `StudentHomeworkDrafts`, owner 23.12.2026: an
 * unissued draft is visible at the student, or a second homework is prepared next to it). One alone says what it is and when it is due, «Черновик · до
 * пятницы» — that the student does not see it is written on its own page —, on the right the size of the set, «4 номера», or a spinner while the AI selects
 * it (98 §3.5); it opens the draft. From two on they are one closed row «Черновики ДЗ (3)»: both tabs are opened for what stands under it, and three
 * drafts put that a screen lower. Under that name the deadline is what tells one from another, in the words of every row of a draft: «Черновик» stood there
 * five times (Анна, round 10). No drafts — nothing; a read that failed says so, or the teacher would believe
 * that nothing is prepared.
 */
export function StudentDrafts({ drafts, open, onToggle, panel = false }: StudentDraftsProps) {
  const styles = useStyles();
  const theme = useTheme();
  const panelRow = usePanelRow();
  const navigation = useAppNavigation();
  const { dict, m, locale, zone } = useI18n();
  const now = useNowTick(60_000);
  const t = dict.planner.homeworkPlans;
  const failure = loadFailureOf(drafts);

  if (!drafts.data) {
    return failure ? (
      <Notice
        tone="error"
        text={errorText(failure.error, m.common.errors.generic)}
        action={<TextButton label={m.common.actions.retry} disabled={drafts.isFetching} onPress={() => void drafts.refetch()} testID="student-drafts-retry" />}
        testID="student-drafts-error"
      />
    ) : null;
  }
  if (drafts.data.length === 0) return null;

  const all = drafts.data;
  const rows = all.map((draft, index) => {
    const deadline = deadlineCaption(draft.deadlineAt, false, now, locale, m.common.deadline, zone);
    const size = draft.numbersCount > 0 ? plural(locale, draft.numbersCount, t.list.numberForms) : null;
    return (
      <ListRow
        key={draft.id}
        title={draft.title}
        titleLines={2}
        {...(panel ? panelRow(false, index < all.length - 1) : null)}
        subtitleNode={
          <FactLine
            facts={[
              all.length < 2 ? m.teacher.review.draft : null,
              <Text key="deadline" variant="small" color={deadline.attention ? 'redText' : 'textMuted'}>
                {keepTogether(deadline.text)}
              </Text>,
            ]}
          />
        }
        right={draft.selecting ? <Spinner size={theme.sizes.icon.sm} color="accentSolid" /> : undefined}
        // An empty set has no figure: «0» would only say that something went wrong, and that is on the draft's page.
        meta={size ?? undefined}
        accessibilityLabel={[
          draft.title,
          t.studentDrafts.title,
          draft.selecting ? t.list.selecting : size,
          draft.deadlineAt ? format(t.list.deadline, { date: formatDayMonthTime(draft.deadlineAt, locale, zone, now) }) : null,
        ]
          .filter(Boolean)
          .join('. ')}
        accessibilityHint={t.studentDrafts.open}
        onPress={() => navigation.open({ screen: 'planner.draftBoard', planId: draft.id })}
        testID={`student-draft-${draft.id}`}
      />
    );
  });
  const list = panel ? (
    <View testID="student-drafts">{rows}</View>
  ) : (
    <ListCard accessibilityLabel={dict.planner.lessonsSection.drafts} testID="student-drafts">
      {rows}
    </ListCard>
  );
  if (all.length < 2) return list;
  return (
    <View>
      <View style={panel ? styles.toggleInPanel : null}>
        <DisclosureRow label={format(m.teacher.assign.drafts, { n: all.length })} expanded={open} onToggle={onToggle} testID="student-drafts-toggle" />
      </View>
      {open ? list : null}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  toggleInPanel: { paddingHorizontal: t.space.card },
}));

import { useState } from 'react';
import { View } from 'react-native';

import { errorText } from '@/api';
import { DisclosureRow } from '@/components/disclosure-row';
import { loadFailureOf } from '@/components/load-failure';
import { formatDayMonthTime } from '@/domain/dates';
import { format, plural, useI18n } from '@/i18n';
import { useAppNavigation } from '@/navigation';
import { useNowTick } from '@/services/clock';
import { useTheme } from '@/theme';
import { ListCard, ListRow, Notice, Spinner, TextButton } from '@/ui';

import { usePanelRow } from '../students/use-panel-row';
import type { StudentDraftsQuery } from './use-student-drafts';

export type StudentDraftsProps = {
  drafts: StudentDraftsQuery;
  /** Over the list panel of a tablet: its rows and lines stand as those of the panel (`usePanelRow`). */
  panel?: boolean;
  /** From two drafts on they are one closed row «Черновики ДЗ (3)»: «Выдать» is opened for its numbers. */
  folded?: boolean;
};

/**
 * The student's homework drafts over «Выдать» and «Проверка» (the site's `StudentHomeworkDrafts`, owner 23.12.2026: an
 * unissued draft is visible at the student, or a second homework is prepared next to it). A row says what it is, «Черновик» — that
 * the student does not see it is spoken here and written on its own page —, on the right the size of the set, or a spinner while the AI selects it (98 §3.5); it
 * opens the draft. On «Выдать» several of them are folded, or the numbers to choose began a screen lower. The deadline is spoken. No drafts — nothing; a read that failed says so, or the teacher would believe
 * that nothing is prepared.
 */
export function StudentDrafts({ drafts, panel = false, folded = false }: StudentDraftsProps) {
  const theme = useTheme();
  const panelRow = usePanelRow();
  const navigation = useAppNavigation();
  const { dict, m, locale, zone } = useI18n();
  const now = useNowTick(60_000);
  const t = dict.planner.homeworkPlans;
  const [open, setOpen] = useState(false);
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

  const list = (
    <ListCard accessibilityLabel={dict.planner.lessonsSection.drafts} testID="student-drafts">
      {drafts.data.map((draft) => {
        const size = draft.numbersCount > 0 ? plural(locale, draft.numbersCount, t.list.numberForms) : null;
        return (
          <ListRow
            key={draft.id}
            title={draft.title}
            titleLines={2}
            {...(panel ? panelRow(false, true) : null)}
            subtitle={m.teacher.review.draft}
            right={draft.selecting ? <Spinner size={theme.sizes.icon.sm} color="accentSolid" /> : undefined}
            // An empty set has no figure: «0» would only say that something went wrong, and that is on the draft's page.
            meta={draft.numbersCount > 0 ? String(draft.numbersCount) : undefined}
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
      })}
    </ListCard>
  );
  if (!folded || drafts.data.length < 2) return list;
  return (
    <View>
      <DisclosureRow
        label={format(m.teacher.assign.drafts, { n: drafts.data.length })}
        expanded={open}
        onToggle={() => setOpen(!open)}
        testID="student-drafts-toggle"
      />
      {open ? list : null}
    </View>
  );
}
